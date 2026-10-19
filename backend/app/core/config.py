from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        env_ignore_empty=True,
        extra="ignore",
    )

    groq_api_key: SecretStr | None = None
    groq_model: Literal["openai/gpt-oss-20b"] = "openai/gpt-oss-20b"
    groq_max_completion_tokens: int = Field(default=1024, ge=64, le=2048)
    groq_timeout_seconds: float = Field(default=7, gt=0, le=8)
    groq_requests_per_minute: int = Field(default=5, ge=1, le=30)
    groq_daily_request_limit: int = Field(default=100, ge=1, le=10000)

    # Legacy configuration retained; the chatbot never falls back to OpenAI.
    openai_api_key: SecretStr | None = None
    openai_model: str = ""
    openai_reasoning_effort: Literal["none", "low", "medium", "high"] | None = None
    openai_max_output_tokens: int = Field(default=600, ge=64, le=2000)
    openai_timeout_seconds: float = Field(default=7, gt=0, le=8)
    openai_requests_per_minute: int = Field(default=5, ge=1, le=30)
    openai_daily_request_limit: int = Field(default=100, ge=1, le=10000)

    cte_email_accounts: SecretStr | None = None
    app_env: str = "development"
    app_name: str = "proa-api"
    api_v1_prefix: str = Field(default="/api/v1", pattern=r"^/[^\s]*[^/\s]$")
    database_url: SecretStr | None = None
    supabase_secret_key: SecretStr | None = None
    supabase_service_role_key: SecretStr | None = None
    invitation_redirect_url: str = "http://127.0.0.1:5173/first-access"
    supabase_url: str | None = None
    supabase_publishable_key: SecretStr | None = None
    # Retained for compatibility with existing local configuration.
    supabase_anon_key: SecretStr | None = None
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]

    @property
    def supabase_admin_key(self) -> SecretStr | None:
        return self.supabase_secret_key or self.supabase_service_role_key


@lru_cache
def get_settings() -> Settings:
    return Settings()
