import pytest
from pydantic import ValidationError

from ai_engine.entrypoints.http.deps import models_in_order
from ai_engine.settings import Settings


def test_defaults_to_gemini_with_no_fallback() -> None:
    settings = Settings()  # pyright: ignore[reportCallIssue]
    assert (settings.llm_provider, settings.llm_fallback) == ("gemini", None)
    assert settings.gemini_model == "gemini-3.5-flash-lite"


def test_refuses_to_start_without_the_chosen_providers_key(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AIE_LLM_FALLBACK", "openai_compatible")
    with pytest.raises(ValidationError, match="openai_compatible"):
        Settings()  # pyright: ignore[reportCallIssue]


def test_accepts_groq_as_fallback_when_its_key_is_set(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AIE_LLM_FALLBACK", "openai_compatible")
    monkeypatch.setenv("AIE_OPENAI_COMPAT_API_KEY", "gsk-test")
    settings = Settings()  # pyright: ignore[reportCallIssue]
    assert settings.openai_compat_base_url == "https://api.groq.com/openai/v1"
    assert settings.openai_compat_model == "qwen/qwen3.8-27b"


def test_gemini_brings_its_backup_model_before_the_fallback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("AIE_LLM_FALLBACK", "openai_compatible")
    monkeypatch.setenv("AIE_OPENAI_COMPAT_API_KEY", "gsk-test")
    models = models_in_order(Settings())  # pyright: ignore[reportCallIssue]
    assert [p for p, _ in models] == ["gemini", "gemini", "openai_compatible"]
    assert [s.gemini_model for _, s in models[:2]] == [
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
    ]
