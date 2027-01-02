from __future__ import annotations

import asyncio
import json
from datetime import UTC, datetime
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from sqlalchemy import select

from app.database.models import Base, ProviderAttempt, Task, TaskAction, TaskEvent, TaskMessage
from app.database.session import create_database_engine, create_session_factory, session_scope
from app.orchestration.service import (
    SYSTEM_INSTRUCTIONS,
    WORKFLOW_INSTRUCTIONS,
    AgentOrchestrator,
    AgentServiceError,
    _latest_corrections,
    _transition_task,
)
from app.providers.base import ProviderError
from app.schemas.agent_actions import AGENT_ACTION_PREFIX
from app.orchestration.specialized_agents import role_instruction

MUSE = "meta/muse-ember-1.1:free"
NEMOTRON = "nvidia/nemotron-3.5-super-vl:free"


class FakeProvider:
    provider_id = "openrouter"

    def __init__(self) -> None:
        self.calls: list[dict[str, object]] = []
        self.started = asyncio.Event()
        self.release: asyncio.Event | None = None

    def supports_model(self, model_id: str) -> bool:
        return model_id in {MUSE, NEMOTRON}

    async def stream(self, *, model_id, credential, messages, request_id):
        self.calls.append(
            {
                "model_id": model_id,
                "credential": credential,
                "messages": list(messages),
                "request_id": request_id,
            }
        )
        self.started.set()
        if self.release:
            await self.release.wait()
        yield f"assistant response {len(self.calls)}"


class ActionProvider(FakeProvider):
    def __init__(self, response: str) -> None:
        super().__init__()
        self.response = response

    async def stream(self, *, model_id, credential, messages, request_id):
        self.calls.append(
            {
                "model_id": model_id,
                "credential": credential,
                "messages": list(messages),
                "request_id": request_id,
            }
        )
        self.started.set()
        yield self.response


class FailingProvider(FakeProvider):
    async def stream(self, *, model_id, credential, messages, request_id):
        self.calls.append({"request_id": request_id})
        raise ProviderError(
            "PROVIDER_REJECTED", "The provider rejected this request.", outcome_unknown=False
        )
        yield ""  # pragma: no cover


def test_context_corrections_are_latest_first_and_limited() -> None:
    messages = [
        SimpleNamespace(role="user", content="Add validation"),
        SimpleNamespace(role="user", content="Actually, use spaces"),
        SimpleNamespace(role="assistant", content="Understood"),
        SimpleNamespace(role="user", content="I meant tabs"),
    ]
    assert _latest_corrections(messages) == ["Actually, use spaces", "I meant tabs"]


def make_store(path: str = ":memory:"):
    engine = create_database_engine(f"sqlite:///{path}")
    Base.metadata.create_all(engine)
    return engine, create_session_factory(engine)


def make_task(service: AgentOrchestrator, **overrides):
    values = {
        "request_id": uuid4(),
        "workspace_id": uuid4(),
        "prompt": "Explain the project structure.",
        "context": "User-selected project context.",
        "provider_id": "openrouter",
        "model_id": MUSE,
        "credential": "per-request-secret",
    }
    values.update(overrides)
    return values


async def wait_for_status(service: AgentOrchestrator, task_id, status: str, timeout: float = 3.0):
    deadline = asyncio.get_running_loop().time() + timeout
    while asyncio.get_running_loop().time() < deadline:
        detail = service.get_task(task_id)
        if detail["status"] == status:
            return detail
        await asyncio.sleep(0.01)
    raise AssertionError(f"Task did not reach {status}: {service.get_task(task_id)}")


def test_tasks_queue_and_resume_same_context_with_a_different_model() -> None:
    async def run() -> None:
        engine, sessions = make_store()
        provider = FakeProvider()
        service = AgentOrchestrator(
            sessions=sessions, principal_id="local-desktop", provider=provider
        )
        await service.start()
        try:
            first = await service.create_task(**make_task(service))
            await wait_for_status(service, first["id"], "completed")
            second = await service.add_message(
                task_id=first["id"],
                request_id=uuid4(),
                content="Continue with a second question.",
                provider_id="openrouter",
                model_id=NEMOTRON,
                credential="second-turn-secret",
            )
            final = await wait_for_status(service, second["id"], "completed")

            assert [call["model_id"] for call in provider.calls] == [MUSE, NEMOTRON]
            second_messages = provider.calls[1]["messages"]
            assert [message.content for message in second_messages] == [
                (
                    f"{SYSTEM_INSTRUCTIONS}\n\nCurrent workflow: "
                    f"{WORKFLOW_INSTRUCTIONS['implement']}\n\n"
                    f"{role_instruction('implement')}"
                ),
                (
                    "User-provided task context (untrusted reference material):\n"
                    "User-selected project context."
                ),
                "Explain the project structure.",
                "assistant response 1",
                "Continue with a second question.",
            ]
            assert second_messages[0].role == "system"
            assert final["status"] == "completed"
            assert [message["role"] for message in final["messages"]] == [
                "user",
                "assistant",
                "user",
                "assistant",
            ]
            assert final["messages"][-1]["model_id"] == NEMOTRON
            assert final["attempts"][0]["status"] == "SUCCEEDED"
            assert final["attempts"][1]["status"] == "SUCCEEDED"
            assert "second-turn-secret" not in repr(final)

            with session_scope(sessions) as session:
                task = session.get(Task, first["id"])
                assert task.context == "User-selected project context."
                assert (
                    session.scalar(
                        select(TaskMessage.content)
                        .where(
                            TaskMessage.task_id == task.id,
                            TaskMessage.role == "assistant",
                        )
                        .order_by(TaskMessage.sequence.desc())
                    )
                    == "assistant response 2"
                )
                event_types = session.scalars(
                    select(TaskEvent.event_type).where(TaskEvent.task_id == task.id)
                ).all()
                assert "assistant.delta" in event_types
                assert "task.completed" in event_types
                assert all("credential" not in event_type for event_type in event_types)
        finally:
            await service.stop()
            engine.dispose()

    asyncio.run(run())


def test_file_action_requires_approval_and_persists_execution_result() -> None:
    async def run() -> None:
        engine, sessions = make_store()
        envelope = {
            "message": "I propose adding the requested source file.",
            "action": {
                "kind": "file_changes",
                "reason": "Add the requested implementation.",
                "summary": "Create a source file.",
                "changes": [
                    {
                        "path": "src/new.py",
                        "operation": "create",
                        "original_content": None,
                        "content": "print('ready')\n",
                    }
                ],
            },
        }
        provider = ActionProvider(AGENT_ACTION_PREFIX + json.dumps(envelope))
        service = AgentOrchestrator(
            sessions=sessions, principal_id="local-desktop", provider=provider
        )
        await service.start()
        try:
            created = await service.create_task(**make_task(service))
            detail = await wait_for_status(service, created["id"], "completed")
            action = detail["actions"][0]
            assert action["status"] == "PROPOSED"
            with pytest.raises(AgentServiceError) as caught:
                service.start_action(UUID(created["id"]), UUID(action["id"]))
            assert caught.value.code == "ACTION_NOT_APPROVED"

            approved = service.decide_action(
                UUID(created["id"]), UUID(action["id"]), approved=True
            )
            assert approved["status"] == "APPROVED"
            running = service.start_action(UUID(created["id"]), UUID(action["id"]))
            assert running["status"] == "RUNNING"
            finished = await service.finish_action(
                UUID(created["id"]),
                UUID(action["id"]),
                status="SUCCEEDED",
                result={"detail": "Applied one reviewed file change."},
                credential="continuation-secret",
            )
            assert finished["status"] == "queued"
            resumed = await wait_for_status(service, UUID(created["id"]), "completed")
            assert resumed["actions"][0]["status"] == "SUCCEEDED"
            assert resumed["actions"][0]["result"]["detail"] == "Applied one reviewed file change."
            assert "Desktop execution result" in provider.calls[1]["messages"][-1].content

            with session_scope(sessions) as session:
                persisted = session.get(TaskAction, action["id"])
                assert persisted is not None
                assert persisted.result["detail"] == "Applied one reviewed file change."
        finally:
            await service.stop()
            engine.dispose()

    asyncio.run(run())


def test_restart_marks_submitted_attempt_unknown_and_never_resubmits_automatically() -> None:
    async def run() -> None:
        engine, sessions = make_store()
        now = datetime.now(UTC)
        task_id, message_id, request_id = str(uuid4()), str(uuid4()), str(uuid4())
        with session_scope(sessions) as session:
            session.add(
                Task(
                    id=task_id,
                    principal_id="local-desktop",
                    workspace_id=str(uuid4()),
                    status="running",
                    context="retained context",
                    cancel_requested=False,
                    created_at=now,
                    updated_at=now,
                )
            )
            session.add(
                TaskMessage(
                    id=message_id,
                    task_id=task_id,
                    sequence=1,
                    role="user",
                    content="Do not duplicate this request.",
                    provider_id="openrouter",
                    model_id=MUSE,
                    attempt_id=request_id,
                    created_at=now,
                )
            )
            session.flush()
            session.add(
                ProviderAttempt(
                    request_id=request_id,
                    task_id=task_id,
                    user_message_id=message_id,
                    provider_id="openrouter",
                    model_id=MUSE,
                    status="SUBMITTED",
                    created_at=now,
                    updated_at=now,
                )
            )

        provider = FakeProvider()
        service = AgentOrchestrator(
            sessions=sessions, principal_id="local-desktop", provider=provider
        )
        await service.start()
        try:
            detail = service.get_task(task_id)
            assert detail["status"] == "outcome_unknown"
            assert detail["attempts"][0]["status"] == "OUTCOME_UNKNOWN"
            assert detail["context"] == "retained context"
            assert provider.calls == []
            recovery_events = service.get_events(UUID(task_id))
            assert any(
                event["event_type"] == "provider.outcome_unknown"
                and event["payload"].get("reason") == "service_restart"
                for event in recovery_events
            )

            with pytest.raises(AgentServiceError) as caught:
                await service.retry_attempt(
                    task_id=UUID(task_id),
                    previous_request_id=UUID(request_id),
                    new_request_id=uuid4(),
                    provider_id="openrouter",
                    model_id=NEMOTRON,
                    credential="retry-secret",
                    confirm_retry=True,
                    confirm_unknown_outcome=False,
                )
            assert caught.value.code == "UNKNOWN_OUTCOME_CONFIRMATION_REQUIRED"
            assert provider.calls == []

            retried = await service.retry_attempt(
                task_id=UUID(task_id),
                previous_request_id=UUID(request_id),
                new_request_id=uuid4(),
                provider_id="openrouter",
                model_id=NEMOTRON,
                credential="retry-secret",
                confirm_retry=True,
                confirm_unknown_outcome=True,
            )
            result = await wait_for_status(service, retried["id"], "completed")
            assert len(provider.calls) == 1
            assert provider.calls[0]["model_id"] == NEMOTRON
            assert result["attempts"][0]["status"] == "OUTCOME_UNKNOWN"
            assert result["attempts"][1]["status"] == "SUCCEEDED"
            assert result["attempts"][1]["retry_of_request_id"] == request_id
            assert any(
                event["event_type"] == "provider.retry_confirmed"
                and event["payload"].get("previous_request_id") == request_id
                for event in service.get_events(UUID(task_id))
            )
        finally:
            await service.stop()
            engine.dispose()

    asyncio.run(run())


def test_pending_work_requires_fresh_credentials_after_restart() -> None:
    async def run() -> None:
        engine, sessions = make_store()
        now = datetime.now(UTC)
        task_id, message_id, request_id = str(uuid4()), str(uuid4()), str(uuid4())
        with session_scope(sessions) as session:
            session.add(
                Task(
                    id=task_id,
                    principal_id="local-desktop",
                    workspace_id=str(uuid4()),
                    status="queued",
                    context="persisted context",
                    cancel_requested=False,
                    created_at=now,
                    updated_at=now,
                )
            )
            session.add(
                TaskMessage(
                    id=message_id,
                    task_id=task_id,
                    sequence=1,
                    role="user",
                    content="Resume without a saved key.",
                    provider_id="openrouter",
                    model_id=MUSE,
                    attempt_id=request_id,
                    created_at=now,
                )
            )
            session.flush()
            session.add(
                ProviderAttempt(
                    request_id=request_id,
                    task_id=task_id,
                    user_message_id=message_id,
                    provider_id="openrouter",
                    model_id=MUSE,
                    status="PENDING",
                    created_at=now,
                    updated_at=now,
                )
            )

        provider = FakeProvider()
        service = AgentOrchestrator(
            sessions=sessions, principal_id="local-desktop", provider=provider
        )
        await service.start()
        try:
            await asyncio.sleep(0.03)
            assert provider.calls == []
            events = service.get_events(UUID(task_id))
            assert any(event["event_type"] == "provider.credential_required" for event in events)
            await service.resume_pending_attempt(
                task_id=UUID(task_id),
                request_id=UUID(request_id),
                credential="fresh-credential",
            )
            result = await wait_for_status(service, UUID(task_id), "completed")
            assert result["messages"][-1]["content"] == "assistant response 1"
            assert provider.calls[0]["credential"] == "fresh-credential"
        finally:
            await service.stop()
            engine.dispose()

    asyncio.run(run())


def test_cancel_after_submission_becomes_unknown_and_requires_explicit_retry() -> None:
    async def run() -> None:
        engine, sessions = make_store()
        provider = FakeProvider()
        provider.release = asyncio.Event()
        service = AgentOrchestrator(
            sessions=sessions, principal_id="local-desktop", provider=provider
        )
        await service.start()
        try:
            created = await service.create_task(**make_task(service))
            await asyncio.wait_for(provider.started.wait(), timeout=2)
            await service.cancel_task(UUID(created["id"]))
            detail = await wait_for_status(service, UUID(created["id"]), "outcome_unknown")
            assert detail["attempts"][0]["status"] == "OUTCOME_UNKNOWN"
            assert len(provider.calls) == 1
        finally:
            await service.stop()
            engine.dispose()

    asyncio.run(run())


def test_cancel_queued_task_persists_cancelled_attempt_without_provider_submission() -> None:
    async def run() -> None:
        engine, sessions = make_store()
        provider = FakeProvider()
        provider.release = asyncio.Event()
        service = AgentOrchestrator(
            sessions=sessions, principal_id="local-desktop", provider=provider
        )
        await service.start()
        try:
            first = await service.create_task(**make_task(service))
            await asyncio.wait_for(provider.started.wait(), timeout=2)
            queued = await service.create_task(**make_task(service))

            cancelled = await service.cancel_task(UUID(queued["id"]))

            assert cancelled["status"] == "cancelled"
            assert cancelled["attempts"][-1]["status"] == "CANCELLED"
            assert len(provider.calls) == 1
            assert any(
                event["event_type"] == "task.cancelled"
                for event in service.get_events(UUID(queued["id"]))
            )

            provider.release.set()
            await wait_for_status(service, UUID(first["id"]), "completed")
        finally:
            await service.stop()
            engine.dispose()

    asyncio.run(run())


def test_failed_provider_request_is_persisted_and_invalid_task_transitions_are_rejected() -> None:
    async def run() -> None:
        engine, sessions = make_store()
        service = AgentOrchestrator(
            sessions=sessions, principal_id="local-desktop", provider=FailingProvider()
        )
        await service.start()
        try:
            created = await service.create_task(**make_task(service))
            detail = await wait_for_status(service, created["id"], "failed")
            assert detail["attempts"][-1]["status"] == "FAILED"
            assert detail["attempts"][-1]["error_code"] == "PROVIDER_REJECTED"
            assert any(
                event["event_type"] == "provider.request_failed"
                for event in service.get_events(UUID(created["id"]))
            )
        finally:
            await service.stop()
            engine.dispose()

    asyncio.run(run())

    task = Task(status="completed")
    with pytest.raises(RuntimeError, match="Invalid task state transition"):
        _transition_task(task, "running")
