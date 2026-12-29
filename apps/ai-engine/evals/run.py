import argparse
import asyncio
import json
import time
from contextlib import AsyncExitStack
from dataclasses import asdict
from datetime import UTC, datetime

from ai_engine.core.answer import settle
from ai_engine.core.errors import DiagnosisError
from ai_engine.entrypoints.http.deps import open_reconciler
from ai_engine.jobs.assets import DIAGNOSE_PROMPT_VERSION, load_diagnose_prompt
from ai_engine.jobs.diagnose import Reconcile
from ai_engine.settings import LlmProvider, Settings, get_settings
from diagnosis_contract import NotRunStatus, SpecialistNotRun, SpecialistSources
from evals.manifest import PHOTO_DIR, RECORDINGS_DIR, RUNS_DIR, Case, load_cases
from evals.photos import encode_photo
from evals.scoring import CaseScore, failed, pass_rates, score

# The eval may retry what the app must not: a repeat only costs time on a free tier
RETRYABLE = frozenset({"llm_rate_limited", "llm_unavailable", "llm_timeout"})
RETRY_DELAYS_S = (15.0, 30.0, 60.0)

NOT_RECORDED = SpecialistNotRun(status=NotRunStatus.skipped, reason="Not recorded for this case")


def recorded_sources(case: Case) -> SpecialistSources:
    path = RECORDINGS_DIR / f"{case.id}.json"
    if not path.exists():
        return SpecialistSources(plant_id=NOT_RECORDED, plantnet=NOT_RECORDED)
    return SpecialistSources.model_validate(json.loads(path.read_text("utf-8"))["sources"])


async def run_case(case: Case, reconcile: Reconcile, pace_s: float) -> CaseScore:
    photos = [encode_photo(PHOTO_DIR / p) for p in case.photos]
    sources = recorded_sources(case)
    for delay in (*RETRY_DELAYS_S, None):
        start = time.perf_counter()
        try:
            diagnosis = settle(await reconcile(photos, sources))
        except DiagnosisError as e:
            if e.code not in RETRYABLE or delay is None:
                return failed(case.id, e.code, time.perf_counter() - start)
            print(f"  {case.id}: {e.code}, retrying in {delay:.0f}s")
            await asyncio.sleep(delay)
            continue
        result = score(case.id, case.labels, diagnosis, time.perf_counter() - start)
        await asyncio.sleep(pace_s)
        return result
    raise AssertionError("unreachable")


def mark(value: bool | None) -> str:
    return "-" if value is None else ("✓" if value else "✗")


def report(scores: list[CaseScore], title: str) -> str:
    cols = ["is_plant", "species", "health", "issues", "pets_safe", "care_present", "retake"]
    lines = [f"## {title}", "", "| case | " + " | ".join(cols) + " | s | answer |"]
    lines.append("|" + "---|" * (len(cols) + 3))
    for s in scores:
        cells = [mark(s.checks[c]) for c in cols] if s.error is None else [s.error, *[""] * 6]
        lines.append(f"| {s.case_id} | " + " | ".join(cells) + f" | {s.seconds:.1f} | {s.answer} |")
    rates = pass_rates(scores)
    lines += ["", "| check | passed |", "|---|---|"]
    lines += [f"| {k} | {p}/{n} |" for k, (p, n) in rates.items() if n]
    errors = sum(1 for s in scores if s.error)
    passed = sum(1 for s in scores if s.passed)
    lines += ["", f"**{passed}/{len(scores)} cases fully passed**, {errors} errors."]
    return "\n".join(lines)


def model_name(provider: LlmProvider, settings: Settings) -> str:
    return {
        "gemini": settings.gemini_model,
        "openai_compatible": settings.openai_compat_model,
        "claude": settings.claude_model,
    }[provider]


async def main(
    provider: LlmProvider | None, prompt_version: int, only: set[str] | None, pace_s: float
) -> None:
    settings = get_settings()
    chosen = provider or settings.llm_provider
    cases = load_cases(only)
    async with AsyncExitStack() as stack:
        reconcile = await open_reconciler(
            chosen, settings, load_diagnose_prompt(prompt_version), stack
        )
        # One case at a time with a pause: free tiers allow only a few requests a minute
        scores = [await run_case(c, reconcile, pace_s) for c in cases]
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    model = model_name(chosen, settings)
    title = f"{chosen} {model} · prompt v{prompt_version} · {stamp}"
    print(report(scores, title))
    RUNS_DIR.mkdir(parents=True, exist_ok=True)
    out = RUNS_DIR / f"{stamp}-{model.replace('/', '_')}-p{prompt_version}.json"
    payload = {
        "provider": chosen,
        "model": model,
        "prompt_version": prompt_version,
        "scores": [asdict(s) for s in scores],
    }
    out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"\nSaved {out}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run the PlantSense eval set")
    parser.add_argument("--provider", choices=["gemini", "openai_compatible", "claude"])
    parser.add_argument("--prompt-version", type=int, default=DIAGNOSE_PROMPT_VERSION)
    parser.add_argument("--only", nargs="*", help="case ids (default: all)")
    parser.add_argument("--pace", type=float, default=10.0, help="seconds between cases")
    args = parser.parse_args()
    only = set(args.only) if args.only else None
    asyncio.run(main(args.provider, args.prompt_version, only, args.pace))
