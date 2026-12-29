import pytest

from ai_engine.core.answer import RETAKE_ADVICE, settle
from diagnosis_contract import HealthVerdict, Issue, Likelihood, PhotoQuality, SpecialistAgreement
from tests.factories import diagnosis


def test_a_poor_photo_never_gets_a_verdict() -> None:
    issue = Issue(
        name="Yellowing",
        likelihood=Likelihood.high,
        evidence="Pale leaves",
        specialist_agreement=SpecialistAgreement.not_reported,
    )
    settled = settle(diagnosis(photo_quality=PhotoQuality.poor, issues=[issue]))
    assert settled.health == HealthVerdict.uncertain
    assert settled.issues[0].likelihood == Likelihood.low
    assert settled.retake_advice == RETAKE_ADVICE


def test_keeps_the_models_own_retake_advice() -> None:
    settled = settle(diagnosis(photo_quality=PhotoQuality.poor, retake_advice="Move closer."))
    assert settled.retake_advice == "Move closer."


@pytest.mark.parametrize(
    "answer",
    [
        diagnosis(),
        diagnosis(photo_quality=PhotoQuality.limited),
        diagnosis(photo_quality=PhotoQuality.poor, is_plant=False),
    ],
)
def test_leaves_every_other_answer_alone(answer: object) -> None:
    assert settle(answer) == answer  # pyright: ignore[reportArgumentType]
