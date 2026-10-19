import json

from ai_engine.core.untrusted import wrap_untrusted
from diagnosis_contract import Diagnosis, SpecialistSources


def render_evidence(sources: SpecialistSources) -> str:
    """The user turn text: specialist results fenced as data, then the task."""
    results = wrap_untrusted("specialist_results", sources.model_dump_json(indent=2))
    return f"{results}\n\nDiagnose the plant in the photos above."


def with_json_instructions(system: str) -> str:
    """For models with only a JSON mode: the schema goes into the system prompt."""
    schema = json.dumps(Diagnosis.model_json_schema())
    return f"{system}\n\nReply with only a JSON object that matches this JSON Schema:\n{schema}"
