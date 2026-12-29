from functools import lru_cache
from typing import Literal, Self

from pydantic import AliasChoices, Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

LlmProvider = Literal["gemini", "openai_compatible", "claude"]


class Settings(BaseSettings):
    # Empty values in .env (copied from .env.example) count as unset, so defaults apply
    model_config = SettingsConfigDict(
        env_prefix="AIE_", env_file=".env", env_ignore_empty=True, extra="ignore"
    )

    env: Literal["development", "test", "production"] = "development"
    # The deployed git SHA; /health uses it as the release
    git_sha: str = Field(
        default="dev", validation_alias=AliasChoices("AIE_GIT_SHA", "VERCEL_GIT_COMMIT_SHA")
    )
    service_token: SecretStr

    # The model that writes the diagnosis; the fallback answers when it is rate limited or down
    llm_provider: LlmProvider = "gemini"
    llm_fallback: LlmProvider | None = None
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    # Asked when gemini_model is busy or over its limit; each model has its own quota
    gemini_backup_model: str = "gemini-3.1-flash-lite"
    # Any OpenAI-compatible endpoint: Groq by default, Ollama or OpenRouter by changing these
    openai_compat_base_url: str = "https://api.groq.com/openai/v1"
    openai_compat_api_key: SecretStr | None = None
    openai_compat_model: str = "qwen/qwen3.8-27b"
    anthropic_api_key: SecretStr | None = None
    claude_model: str = "claude-sonnet-5-5"

    # Each specialist is skipped while its key is unset
    plant_id_api_key: SecretStr | None = None
    plantnet_api_key: SecretStr | None = None

    @model_validator(mode="after")
    def _llm_keys_present(self) -> Self:
        keys = {
            "gemini": self.gemini_api_key,
            "openai_compatible": self.openai_compat_api_key,
            "claude": self.anthropic_api_key,
        }
        for provider in filter(None, [self.llm_provider, self.llm_fallback]):
            if keys[provider] is None:
                raise ValueError(
                    f"AIE_LLM_PROVIDER/AIE_LLM_FALLBACK uses {provider} without its key"
                )
        return self


@lru_cache
def get_settings() -> Settings:
    # Fails at startup when a required variable is missing
    return Settings()  # pyright: ignore[reportCallIssue]
