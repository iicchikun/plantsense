import json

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
    "photo_quality": "good",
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
                    "is_healthy_probability": 0.2,
                    "species": [],
                    "diseases": [],
                },
            },
            "plantnet": {"status": "skipped", "reason": "No API key configured"},
        }
    )
    assert isinstance(sources.plant_id, PlantIdOk)
    assert isinstance(sources.plantnet, SpecialistNotRun)


def test_diagnosis_schema_keeps_descriptions_for_the_model() -> None:
    props = Diagnosis.model_json_schema()["properties"]
    assert "plain-language" in props["summary"]["description"]


def test_request_takes_at_most_three_photos() -> None:
    photo = {"media_type": "image/jpeg", "data": "/9j/4AAQ"}
    assert len(DiagnoseRequest.model_validate({"images": [photo]}).images) == 1
    with pytest.raises(ValidationError):
        DiagnoseRequest.model_validate({"images": [photo] * 4})


def test_care_guide_is_optional_and_shown_to_the_model() -> None:
    assert Diagnosis.model_validate(DIAGNOSIS).care is None
    props = Diagnosis.model_json_schema()["properties"]
    assert "care" in props
    assert "care" not in Diagnosis.model_json_schema().get("required", [])


def test_unset_optional_fields_serialise_as_null_for_the_ts_side() -> None:
    sent = json.loads(Diagnosis.model_validate(DIAGNOSIS).model_dump_json())
    assert sent["care"] is None
    assert sent["plant"]["about"] is None
