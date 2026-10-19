import argparse
import asyncio
import json
from datetime import UTC, datetime
from functools import partial

from pydantic import SecretStr

from ai_engine.clients import perenual, plant_id, plantnet
from ai_engine.clients.http import specialist_http
from ai_engine.jobs.diagnose import gather_sources
from ai_engine.settings import get_settings
from evals.manifest import PHOTO_DIR, RECORDINGS_DIR, load_cases
from evals.photos import encode_photo


def _key(secret: SecretStr | None) -> str | None:
    return secret.get_secret_value() if secret else None


async def main(only: set[str] | None) -> None:
    """Ask the real specialists once per case and keep their answers for replay."""
    settings = get_settings()
    pid, pnet = _key(settings.plant_id_api_key), _key(settings.plantnet_api_key)
    pere = _key(settings.perenual_api_key)
    RECORDINGS_DIR.mkdir(exist_ok=True)
    async with specialist_http() as http:
        for case in load_cases(only):
            photos = [encode_photo(PHOTO_DIR / p) for p in case.photos]
            sources = await gather_sources(
                photos,
                plant_id=partial(plant_id.assess, http, pid) if pid else None,
                plantnet=partial(plantnet.identify, http, pnet) if pnet else None,
                care_lookup=partial(perenual.lookup, http, pere) if pere else None,
            )
            record = {
                "recorded_at": datetime.now(UTC).isoformat(timespec="seconds"),
                "sources": sources.model_dump(mode="json"),
            }
            path = RECORDINGS_DIR / f"{case.id}.json"
            path.write_text(
                json.dumps(record, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
            )
            perenual_status = sources.perenual.status if sources.perenual else "-"
            print(
                f"{case.id}: plant_id={sources.plant_id.status} "
                f"plantnet={sources.plantnet.status} perenual={perenual_status}"
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Record specialist answers for eval cases")
    parser.add_argument("--only", nargs="*", help="case ids (default: all)")
    args = parser.parse_args()
    asyncio.run(main(set(args.only) if args.only else None))
