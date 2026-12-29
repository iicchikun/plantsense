from typing import Final

from diagnosis_contract import Diagnosis, HealthVerdict, Likelihood, PhotoQuality

RETAKE_ADVICE: Final = (
    "Hold the phone still in daylight. "
    "Take one photo of the whole plant and one of a leaf up close."
)


def settle(diagnosis: Diagnosis) -> Diagnosis:
    """Models still give a verdict on photos they call poor, so hold them to "not sure"."""
    if diagnosis.photo_quality != PhotoQuality.poor or not diagnosis.is_plant:
        return diagnosis
    return diagnosis.model_copy(
        update={
            "health": HealthVerdict.uncertain,
            "issues": [
                i.model_copy(update={"likelihood": Likelihood.low}) for i in diagnosis.issues
            ],
            "retake_advice": diagnosis.retake_advice or RETAKE_ADVICE,
        }
    )
