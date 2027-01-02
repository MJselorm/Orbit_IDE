from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy.engine import URL


def _default_database_url() -> str:
    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        database_path = Path(local_app_data) / "Orbit" / "agent-service.sqlite3"
    else:
        database_path = Path.home() / ".local" / "share" / "Orbit" / "agent-service.sqlite3"
    return URL.create("sqlite", database=str(database_path)).render_as_string(hide_password=False)


@dataclass(frozen=True)
class Settings:
    database_url: str
    api_token: str
    principal_id: str = "local-desktop"
    database_migration_url: str = ""
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    provider_timeout_seconds: float = 90.0
    worker_count: int = 1
    max_response_characters: int = 100_000
    log_level: str = "INFO"
    neon_auth_base_url: str = ""
    neon_auth_jwks_url: str = ""

    @classmethod
    def from_environment(cls) -> Settings:
        agent_database_url = os.environ.get("ORBIT_AGENT_DATABASE_URL")
        database_url = (
            agent_database_url
            or os.environ.get("DATABASE_URL")
            or os.environ.get("AI_DATABASE_URL")
            or _default_database_url()
        )
        if agent_database_url:
            migration_url = (
                os.environ.get("ORBIT_AGENT_DATABASE_DIRECT_URL") or agent_database_url
            )
        else:
            migration_url = os.environ.get("DATABASE_URL_UNPOOLED") or database_url
        return cls(
            database_url=database_url,
            api_token=os.environ.get("ORBIT_AGENT_API_TOKEN", ""),
            principal_id=os.environ.get("ORBIT_AGENT_PRINCIPAL_ID", "local-desktop"),
            database_migration_url=migration_url,
            openrouter_base_url=os.environ.get(
                "ORBIT_OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1"
            ),
            provider_timeout_seconds=float(
                os.environ.get("ORBIT_AGENT_PROVIDER_TIMEOUT_SECONDS", "90")
            ),
            worker_count=int(os.environ.get("ORBIT_AGENT_WORKER_COUNT", "1")),
            max_response_characters=int(
                os.environ.get("ORBIT_AGENT_MAX_RESPONSE_CHARACTERS", "100000")
            ),
            log_level=os.environ.get("ORBIT_AGENT_LOG_LEVEL", "INFO"),
            neon_auth_base_url=os.environ.get("NEON_AUTH_BASE_URL", "").rstrip("/"),
            neon_auth_jwks_url=os.environ.get("NEON_AUTH_JWKS_URL", ""),
        )

    def validate(self) -> None:
        if len(self.api_token) < 32:
            raise ValueError("ORBIT_AGENT_API_TOKEN must contain at least 32 characters.")
        if not self.principal_id or len(self.principal_id) > 128:
            raise ValueError("ORBIT_AGENT_PRINCIPAL_ID must contain 1 to 128 characters.")
        if self.provider_timeout_seconds <= 0 or self.provider_timeout_seconds > 600:
            raise ValueError("Provider timeout must be between 1 and 600 seconds.")
        if self.worker_count != 1:
            raise ValueError("The local SQLite service currently supports one worker.")
        if not 1_000 <= self.max_response_characters <= 1_000_000:
            raise ValueError("Response limit must be between 1,000 and 1,000,000 characters.")
        if self.log_level.upper() not in {"CRITICAL", "ERROR", "WARNING", "INFO", "DEBUG"}:
            raise ValueError("ORBIT_AGENT_LOG_LEVEL must be a standard Python log level.")
