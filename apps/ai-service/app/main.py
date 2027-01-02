from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from time import perf_counter
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.api.assessment_routes import create_assessment_router
from app.api.routes import create_api_router
from app.core.config import Settings
from app.core.logging import configure_structured_logging
from app.database.migration_runner import upgrade_database
from app.database.models import Base
from app.database.session import create_database_engine, create_session_factory
from app.orchestration.service import AgentOrchestrator, AgentServiceError
from app.providers.openrouter import OpenRouterProvider


def create_app(
    *,
    settings: Settings | None = None,
    provider: Any | None = None,
    run_migrations: bool = True,
) -> FastAPI:
    configuration = settings or Settings.from_environment()
    logger = configure_structured_logging(configuration.log_level)
    engine = create_database_engine(configuration.database_url)
    sessions = create_session_factory(engine)
    model_provider = provider or OpenRouterProvider(
        base_url=configuration.openrouter_base_url,
        timeout_seconds=configuration.provider_timeout_seconds,
    )
    orchestrator = AgentOrchestrator(
        sessions=sessions,
        principal_id=configuration.principal_id,
        provider=model_provider,
        max_response_characters=configuration.max_response_characters,
    )

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        configuration.validate()
        logger.info("service.starting", extra={"principal_id": configuration.principal_id})
        if run_migrations:
            upgrade_database(configuration.database_migration_url or configuration.database_url)
        else:
            Base.metadata.create_all(engine)
        await orchestrator.start()
        logger.info("service.ready", extra={"worker_count": configuration.worker_count})
        try:
            yield
        finally:
            logger.info("service.stopping")
            await orchestrator.stop()
            engine.dispose()
            logger.info("service.stopped")

    application = FastAPI(
        title="Orbit Agent Service",
        version="1.0.0",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
        lifespan=lifespan,
    )
    application.state.agent_orchestrator = orchestrator
    application.state.session_factory = sessions
    application.include_router(create_api_router(configuration))
    application.include_router(create_assessment_router(configuration))

    @application.middleware("http")
    async def log_request(request: Request, call_next: Any) -> Any:
        started_at = perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            logger.exception(
                "request.failed",
                extra={"method": request.method, "path": request.url.path},
            )
            raise
        logger.info(
            "request.completed",
            extra={
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": round((perf_counter() - started_at) * 1000, 2),
            },
        )
        return response

    @application.exception_handler(AgentServiceError)
    async def handle_agent_error(_request: Request, error: AgentServiceError) -> JSONResponse:
        return JSONResponse(
            status_code=error.status_code,
            content={"error": {"code": error.code, "message": str(error)}},
        )

    return application


app = create_app()
