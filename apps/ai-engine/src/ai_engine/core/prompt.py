from ai_engine.core.untrusted import wrap_untrusted
from diagnosis_contract import SpecialistSources


def render_evidence(sources: SpecialistSources) -> str:
    """The user turn text: specialist results fenced as data, then the task."""
    results = wrap_untrusted("specialist_results", sources.model_dump_json(indent=2))
    return f"{results}\n\nDiagnose the plant in the photos above."
