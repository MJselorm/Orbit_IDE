from __future__ import annotations

from sqlalchemy import inspect
from sqlalchemy.engine import URL

from app.core.config import Settings
from app.database.migration_runner import upgrade_database
from app.database.session import create_database_engine


def test_alembic_upgrade_is_repeatable_and_does_not_create_credential_columns(tmp_path) -> None:
    database_path = tmp_path / "agent-service.sqlite3"
    database_url = URL.create("sqlite", database=str(database_path)).render_as_string(
        hide_password=False
    )

    upgrade_database(database_url)
    upgrade_database(database_url)

    engine = create_database_engine(database_url)
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert {
            "agent_tasks",
            "agent_task_messages",
            "agent_provider_attempts",
            "agent_task_events",
            "alembic_version",
        }.issubset(tables)
        for table_name in tables - {"alembic_version"}:
            assert "provider_credential" not in {
                column["name"] for column in inspector.get_columns(table_name)
            }
    finally:
        engine.dispose()


def test_settings_prefer_supervisor_database_url_over_neon_urls(monkeypatch) -> None:
    monkeypatch.setenv("DATABASE_URL", "postgresql://app.example/neondb")
    monkeypatch.setenv("DATABASE_URL_UNPOOLED", "postgresql://direct.example/neondb")
    monkeypatch.setenv("ORBIT_AGENT_DATABASE_URL", "sqlite:///./local.sqlite3")

    settings = Settings.from_environment()

    assert settings.database_url == "sqlite:///./local.sqlite3"
    assert settings.database_migration_url == "sqlite:///./local.sqlite3"


def test_settings_use_pooled_neon_url_for_runtime_and_direct_url_for_migrations(
    monkeypatch,
) -> None:
    monkeypatch.delenv("ORBIT_AGENT_DATABASE_URL", raising=False)
    monkeypatch.delenv("ORBIT_AGENT_DATABASE_DIRECT_URL", raising=False)
    monkeypatch.setenv("DATABASE_URL", "postgresql://app.example/neondb")
    monkeypatch.setenv("DATABASE_URL_UNPOOLED", "postgresql://direct.example/neondb")

    settings = Settings.from_environment()

    assert settings.database_url == "postgresql://app.example/neondb"
    assert settings.database_migration_url == "postgresql://direct.example/neondb"
