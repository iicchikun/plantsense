import pytest

from ai_engine.entrypoints.http.app import create_app
from ai_engine.settings import get_settings


def test_empty_values_fall_back_to_defaults(monkeypatch: pytest.MonkeyPatch) -> None:
    # A fresh .env copied from .env.example leaves AIE_GIT_SHA empty
    monkeypatch.setenv("AIE_GIT_SHA", "")
    get_settings.cache_clear()
    assert create_app().version == "dev"
