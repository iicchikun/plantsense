from functools import lru_cache
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Empty values in .env (copied from .env.example) count as unset, so defaults apply
    model_config = SettingsConfigDict(
        env_prefix="AIE_", env_file=".env", env_ignore_empty=True, extra="ignore"
    )

    env: Literal["development", "test", "production"] = "development"
    # The deployed git SHA; /health uses it as the release
    git_sha: str = "dev"
    service_token: SecretStr


@lru_cache
def get_settings() -> Settings:
    # Fails at startup when a required variable is missing
    return Settings()  # pyright: ignore[reportCallIssue]
