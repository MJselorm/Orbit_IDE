from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request, Response, status
from fastapi.responses import StreamingResponse

from app.api.auth import local_client_auth
from app.core.config import Settings
from app.orchestration.service import AgentOrchestrator
from app.providers.openrouter import OPENROUTER_MODELS
from app.schemas.tasks import (
    AgentActionResultSubmission,
    ResumeAttemptSubmission,
    RetryAttemptSubmission,
    TaskActionView,
    TaskDetail,
    TaskEventView,
    TaskMessageSubmission,
    TaskSubmission,
    TaskSummary,
)

MODEL_NAMES = {
    "meta/muse-ember-1.1:free": "Meta: Muse Ember 1.1 (free)",
    "nvidia/nemotron-3.5-super-vl:free": "NVIDIA: Nemotron 3.5 Super VL (free)",
}


def create_api_router(settings: Settings) -> APIRouter:
    router = APIRouter(prefix="/api/v1")
    auth_dependency = local_client_auth(settings)

    @router.get("/health")
    async def health(_principal: str = Depends(auth_dependency)) -> dict[str, str]:
        return {"status": "ok", "api_version": "v1"}

    @router.get("/providers")
    async def providers(
        _principal: str = Depends(auth_dependency),
    ) -> list[dict[str, object]]:
        return [
            {
                "id": "openrouter",
                "name": "OpenRouter",
                "models": [
                    {"id": model_id, "name": MODEL_NAMES[model_id]}
                    for model_id in sorted(OPENROUTER_MODELS)
                ],
            }
        ]

    @router.post("/tasks", response_model=TaskDetail, status_code=status.HTTP_202_ACCEPTED)
    async def create_task(
        body: TaskSubmission,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return await service.create_task(
            request_id=body.request_id,
            workspace_id=body.workspace_id,
            prompt=body.prompt,
            context=body.context,
            provider_id=body.provider_id,
            model_id=body.model_id,
            credential=body.provider_credential.get_secret_value(),
            workflow=body.workflow,
            priority=body.priority,
            scheduled_at=body.scheduled_at,
        )

    @router.get("/tasks", response_model=list[TaskSummary])
    async def list_tasks(
        request: Request,
        _principal: str = Depends(auth_dependency),
        workspace_id: UUID | None = None,
        before: datetime | None = None,
        limit: int = Query(default=50, ge=1, le=100),
    ) -> list[dict[str, object]]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return service.list_tasks(workspace_id=workspace_id, before=before, limit=limit)

    @router.get("/tasks/{task_id}", response_model=TaskDetail)
    async def get_task(
        task_id: UUID,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return service.get_task(task_id)

    @router.get("/tasks/{task_id}/events", response_model=list[TaskEventView])
    async def get_task_events(
        task_id: UUID,
        request: Request,
        _principal: str = Depends(auth_dependency),
        after: int = Query(default=0, ge=0),
        limit: int = Query(default=200, ge=1, le=500),
    ) -> list[dict[str, object]]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return service.get_events(task_id, after=after, limit=limit)

    @router.get("/tasks/{task_id}/events/stream")
    async def stream_task_events(
        task_id: UUID,
        request: Request,
        _principal: str = Depends(auth_dependency),
        after: int = Query(default=0, ge=0),
        timeout: int = Query(default=15, ge=1, le=60),
    ) -> StreamingResponse:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        service.get_task(task_id)

        async def events() -> AsyncIterator[str]:
            cursor = after
            deadline = asyncio.get_running_loop().time() + timeout
            while asyncio.get_running_loop().time() < deadline:
                if await request.is_disconnected():
                    break
                batch = service.get_events(task_id, after=cursor, limit=500)
                if batch:
                    for item in batch:
                        cursor = max(cursor, int(item["id"]))
                        payload = dict(item)
                        created_at = payload.get("created_at")
                        if isinstance(created_at, datetime):
                            payload["created_at"] = created_at.isoformat()
                        yield f"data: {json.dumps(payload)}\n\n"
                    continue
                yield ": keepalive\n\n"
                await asyncio.sleep(0.25)

        return StreamingResponse(
            events(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
            },
        )

    @router.post(
        "/tasks/{task_id}/messages",
        response_model=TaskDetail,
        status_code=status.HTTP_202_ACCEPTED,
    )
    async def add_task_message(
        task_id: UUID,
        body: TaskMessageSubmission,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return await service.add_message(
            task_id=task_id,
            request_id=body.request_id,
            content=body.content,
            provider_id=body.provider_id,
            model_id=body.model_id,
            credential=body.provider_credential.get_secret_value(),
            context=body.context,
            workflow=body.workflow,
        )

    @router.post(
        "/tasks/{task_id}/actions/{action_id}/approve",
        response_model=TaskActionView,
    )
    async def approve_agent_action(
        task_id: UUID,
        action_id: UUID,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return service.decide_action(task_id, action_id, approved=True)

    @router.post(
        "/tasks/{task_id}/actions/{action_id}/reject",
        response_model=TaskActionView,
    )
    async def reject_agent_action(
        task_id: UUID,
        action_id: UUID,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return service.decide_action(task_id, action_id, approved=False)

    @router.post(
        "/tasks/{task_id}/actions/{action_id}/start",
        response_model=TaskActionView,
    )
    async def start_agent_action(
        task_id: UUID,
        action_id: UUID,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return service.start_action(task_id, action_id)

    @router.post(
        "/tasks/{task_id}/actions/{action_id}/result",
        response_model=TaskDetail,
    )
    async def finish_agent_action(
        task_id: UUID,
        action_id: UUID,
        body: AgentActionResultSubmission,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return await service.finish_action(
            task_id,
            action_id,
            status=body.status,
            result=body.model_dump(exclude={"status", "provider_credential"}),
            credential=(
                body.provider_credential.get_secret_value()
                if body.provider_credential is not None
                else None
            ),
        )

    @router.post(
        "/tasks/{task_id}/attempts/{request_id}/resume",
        response_model=TaskDetail,
        status_code=status.HTTP_202_ACCEPTED,
    )
    async def resume_pending_attempt(
        task_id: UUID,
        request_id: UUID,
        body: ResumeAttemptSubmission,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return await service.resume_pending_attempt(
            task_id=task_id,
            request_id=request_id,
            credential=body.provider_credential.get_secret_value(),
        )

    @router.post(
        "/tasks/{task_id}/attempts/{previous_request_id}/retry",
        response_model=TaskDetail,
        status_code=status.HTTP_202_ACCEPTED,
    )
    async def retry_attempt(
        task_id: UUID,
        previous_request_id: UUID,
        body: RetryAttemptSubmission,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return await service.retry_attempt(
            task_id=task_id,
            previous_request_id=previous_request_id,
            new_request_id=body.request_id,
            provider_id=body.provider_id,
            model_id=body.model_id,
            credential=body.provider_credential.get_secret_value(),
            confirm_retry=body.confirm_retry,
            confirm_unknown_outcome=body.confirm_unknown_outcome,
        )

    @router.post("/tasks/{task_id}/cancel", response_model=TaskDetail)
    async def cancel_task(
        task_id: UUID,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> dict[str, object]:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        return await service.cancel_task(task_id)

    @router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
    async def delete_task(
        task_id: UUID,
        request: Request,
        _principal: str = Depends(auth_dependency),
    ) -> Response:
        service: AgentOrchestrator = request.app.state.agent_orchestrator
        service.delete_task(task_id)
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    return router
