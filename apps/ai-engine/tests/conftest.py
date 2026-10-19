import pytest

from ai_engine.settings import get_settings


@pytest.fixture(autouse=True)
def _settings_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AIE_ENV", "test")
    monkeypatch.setenv("AIE_SERVICE_TOKEN", "test-token")
    monkeypatch.delenv("AIE_GIT_SHA", raising=False)
    get_settings.cache_clear()
