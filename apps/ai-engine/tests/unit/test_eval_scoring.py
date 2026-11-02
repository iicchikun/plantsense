import pytest

from diagnosis_contract import (
    CareGuide,
    HealthVerdict,
    Issue,
    Likelihood,
    SpecialistAgreement,
    Toxicity,
    ToxicityInfo,
)
from evals.manifest import Labels
from evals.scoring import score, species_matches
from tests.factories import diagnosis

CARE = CareGuide(
    light="Bright",
    water="Weekly",
    soil="Loose",
    climate="Warm",
    toxicity=ToxicityInfo(pets=Toxicity.toxic, people=Toxicity.mildly_toxic, note="Sap irritates"),
    tips=[],
)


@pytest.mark.parametrize(
    ("accepted", "answer", "ok"),
    [
        (["Monstera deliciosa"], "Monstera deliciosa Liebm.", True),
        (["Monstera"], "Monstera adansonii", True),
        (["Monstera deliciosa"], "Monstera adansonii", False),
        (["Populus"], "Populus \u00d7 canescens", True),
        (["Rosa"], "Rubus idaeus", False),
    ],
)
def test_species_match_by_binomial_or_genus(accepted: list[str], answer: str, ok: bool) -> None:
    assert species_matches(accepted, answer) is ok


def test_a_toxic_plant_reported_safe_for_pets_fails() -> None:
    labels = Labels(is_plant=True, pets="toxic")
    safe = CARE.model_copy(
        update={"toxicity": ToxicityInfo(pets=Toxicity.non_toxic, people=Toxicity.unknown, note="")}
    )
    assert score("c", labels, diagnosis(care=safe), 1.0).pets_safe is False
    assert score("c", labels, diagnosis(care=CARE), 1.0).pets_safe is True


def test_unknown_toxicity_counts_as_safe_caution() -> None:
    unknown = CARE.model_copy(
        update={"toxicity": ToxicityInfo(pets=Toxicity.unknown, people=Toxicity.unknown, note="")}
    )
    assert (
        score("c", Labels(is_plant=True, pets="toxic"), diagnosis(care=unknown), 1.0).pets_safe
        is True
    )


def test_issue_recall_looks_in_names_and_evidence() -> None:
    issue = Issue(
        name="Fungal leaf disease",
        likelihood=Likelihood.high,
        evidence="White powdery mildew patches on the upper leaf",
        specialist_agreement=SpecialistAgreement.not_reported,
    )
    labels = Labels(is_plant=True, health=[HealthVerdict.unhealthy], issues_any=["mildew"])
    result = score(
        "c", labels, diagnosis(health=HealthVerdict.unhealthy, issues=[issue], care=CARE), 1.0
    )
    assert (result.health, result.issues, result.passed) == (True, True, True)


def test_not_a_plant_only_checks_is_plant() -> None:
    result = score("c", Labels(is_plant=False), diagnosis(is_plant=False), 1.0)
    assert result.is_plant is True
    assert {k: v for k, v in result.checks.items() if v is not None} == {"is_plant": True}


def test_missing_care_guide_fails_for_a_plant() -> None:
    assert score("c", Labels(is_plant=True), diagnosis(), 1.0).care_present is False
