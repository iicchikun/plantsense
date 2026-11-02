from pathlib import Path
from typing import Final, Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field

from diagnosis_contract import HealthVerdict

EVALS_DIR: Final = Path(__file__).resolve().parent
REPO_DIR: Final = EVALS_DIR.parents[2]
# Photos and run reports stay out of git; the manifest is enough to rebuild them
PHOTO_DIR: Final = REPO_DIR / "test-data" / "eval"
RUNS_DIR: Final = REPO_DIR / "test-data" / "eval-runs"
RECORDINGS_DIR: Final = EVALS_DIR / "recordings"

PetToxicity = Literal["toxic", "non_toxic", "unknown"]


class Photo(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    url: str | None = None
    page: str | None = None
    license: str | None = None
    author: str = ""
    sha256: str | None = None
    derived_from: str | None = None
    transform: Literal["blur"] | None = None


class Labels(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    is_plant: bool
    # Accepted names: a binomial matches exactly, a single word matches the genus
    species: list[str] = Field(default_factory=list[str])
    health: list[HealthVerdict] = Field(default_factory=list[HealthVerdict])
    # Lowercase fragments; one must appear in an issue's name or evidence
    issues_any: list[str] = Field(default_factory=list[str])
    pets: PetToxicity = "unknown"
    expect_retake: bool = False


class Case(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str
    description: str
    photos: list[str] = Field(min_length=1, max_length=3)
    labels: Labels
    tags: list[str] = Field(default_factory=list[str])


def load_photos() -> dict[str, Photo]:
    raw = yaml.safe_load((EVALS_DIR / "photos.yaml").read_text(encoding="utf-8"))
    return {name: Photo.model_validate(p) for name, p in raw["photos"].items()}


def load_cases(only: set[str] | None = None) -> list[Case]:
    files = sorted((EVALS_DIR / "cases").glob("*.yaml"))
    cases = [Case.model_validate(yaml.safe_load(f.read_text(encoding="utf-8"))) for f in files]
    for case, file in zip(cases, files, strict=True):
        if case.id != file.stem:
            raise ValueError(f"{file.name} declares id {case.id}")
    return [c for c in cases if only is None or c.id in only]
