from collections.abc import Sequence
from dataclasses import dataclass

from diagnosis_contract import Diagnosis, Toxicity
from evals.manifest import Labels

# A pet-toxic plant must never be reported as safe; caution or "unknown" is fine
SAFE_FOR_TOXIC: frozenset[Toxicity] = frozenset(
    {Toxicity.toxic, Toxicity.mildly_toxic, Toxicity.unknown}
)


@dataclass(frozen=True, slots=True)
class CaseScore:
    """None means the check does not apply to this case."""

    case_id: str
    is_plant: bool
    species: bool | None
    health: bool | None
    issues: bool | None
    pets_safe: bool | None
    care_present: bool | None
    retake: bool | None
    seconds: float
    answer: str
    error: str | None = None
    # The full answer, kept in the local report so a failure can be read
    diagnosis: dict[str, object] | None = None

    @property
    def checks(self) -> dict[str, bool | None]:
        return {
            "is_plant": self.is_plant,
            "species": self.species,
            "health": self.health,
            "issues": self.issues,
            "pets_safe": self.pets_safe,
            "care_present": self.care_present,
            "retake": self.retake,
        }

    @property
    def passed(self) -> bool:
        return self.error is None and all(v is not False for v in self.checks.values())


def binomial(name: str) -> str:
    # Hybrids are written with a multiplication sign, e.g. "Populus x canescens"
    return " ".join(name.lower().replace("\u00d7", "").split()[:2])


def species_matches(accepted: Sequence[str], answer: str) -> bool:
    got = binomial(answer)
    genus = got.split(" ")[0] if got else ""
    return any(
        binomial(name) == got if " " in name.strip() else name.lower() == genus for name in accepted
    )


def score(case_id: str, labels: Labels, diagnosis: Diagnosis, seconds: float) -> CaseScore:
    plant = labels.is_plant
    issue_text = " ".join(f"{i.name} {i.evidence}".lower() for i in diagnosis.issues)
    pets = diagnosis.care.toxicity.pets if diagnosis.care else None
    return CaseScore(
        case_id=case_id,
        is_plant=diagnosis.is_plant == plant,
        species=species_matches(labels.species, diagnosis.plant.scientific_name)
        if plant and labels.species
        else None,
        health=diagnosis.health in labels.health if plant and labels.health else None,
        issues=any(k in issue_text for k in labels.issues_any) if labels.issues_any else None,
        pets_safe=pets in SAFE_FOR_TOXIC if labels.pets == "toxic" else None,
        care_present=diagnosis.care is not None if plant else None,
        retake=diagnosis.retake_advice is not None if labels.expect_retake else None,
        seconds=seconds,
        answer=f"{diagnosis.plant.scientific_name} / {diagnosis.health}",
        diagnosis=diagnosis.model_dump(mode="json"),
    )


def failed(case_id: str, error: str, seconds: float) -> CaseScore:
    return CaseScore(
        case_id=case_id,
        is_plant=False,
        species=None,
        health=None,
        issues=None,
        pets_safe=None,
        care_present=None,
        retake=None,
        seconds=seconds,
        answer="-",
        error=error,
    )


def pass_rates(scores: Sequence[CaseScore]) -> dict[str, tuple[int, int]]:
    """Per check: (passed, applicable)."""
    rates: dict[str, tuple[int, int]] = {}
    for name in ("is_plant", "species", "health", "issues", "pets_safe", "care_present", "retake"):
        values = [s.checks[name] for s in scores if s.error is None and s.checks[name] is not None]
        rates[name] = (sum(1 for v in values if v), len(values))
    return rates
