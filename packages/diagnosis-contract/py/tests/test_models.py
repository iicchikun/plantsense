import pytest
from pydantic import ValidationError

from diagnosis_contract import (
    DiagnoseRequest,
    Diagnosis,
    PlantIdOk,
    SpecialistNotRun,
    SpecialistSources,
)

DIAGNOSIS = {
    "is_plant": True,
    "plant": {
        "common_name": "Monstera",
        "scientific_name": "Monstera deliciosa",
        "confidence": "high",
    },
    "health": "healthy",
    "summary": "Looks healthy.",
    "issues": [],
    "actions": [],
    "retake_advice": None,
}


def test_diagnosis_rejects_extra_fields() -> None:
    with pytest.raises(ValidationError):
        Diagnosis.model_validate({**DIAGNOSIS, "severity": 9})


def test_sources_parse_by_status() -> None:
    sources = SpecialistSources.model_validate(
        {
            "plant_id": {
                "status": "ok",
                "data": {
                    "is_plant_probability": 0.99,
                    "is_healthy_probability": None,
                    "species": [],
                    "diseases": [],
                },
            },
            "plantnet": {"status": "skipped", "reason": "No API key configured"},
        }
    )
    assert isinstance(sources.plant_id.root, PlantIdOk)
    assert isinstance(sources.plantnet.root, SpecialistNotRun)


def test_diagnosis_schema_keeps_descriptions_for_the_model() -> None:
    props = Diagnosis.model_json_schema()["properties"]
    assert "plain-language" in props["summary"]["description"]


def test_request_takes_at_most_three_photos() -> None:
    photo = {"media_type": "image/jpeg", "data": "/9j/4AAQ"}
    assert len(DiagnoseRequest.model_validate({"images": [photo]}).images) == 1
    with pytest.raises(ValidationError):
        DiagnoseRequest.model_validate({"images": [photo] * 4})
