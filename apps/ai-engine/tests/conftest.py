from pathlib import Path

import pytest

from ai_engine.settings import get_settings
from diagnosis_contract import EncodedPhoto, PhotoMediaType

FIXTURES = Path(__file__).parent / "fixtures"
# A tiny valid base64 payload; vendors are mocked, so it need not be a real JPEG
JPEG = EncodedPhoto(media_type=PhotoMediaType.image_jpeg, data="/9j/4AAQSkZJRg==")


@pytest.fixture(autouse=True)
def _settings_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AIE_ENV", "test")
    monkeypatch.setenv("AIE_SERVICE_TOKEN", "test-token")
    monkeypatch.setenv("AIE_ANTHROPIC_API_KEY", "sk-ant-test")
    monkeypatch.delenv("AIE_PLANT_ID_API_KEY", raising=False)
    monkeypatch.delenv("AIE_PLANTNET_API_KEY", raising=False)
    monkeypatch.delenv("AIE_GIT_SHA", raising=False)
    get_settings.cache_clear()


def fixture_bytes(name: str) -> bytes:
    return (FIXTURES / name).read_bytes()
