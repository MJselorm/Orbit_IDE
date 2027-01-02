from __future__ import annotations

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, SecretStr, field_validator

OPENROUTER_MODEL_IDS = (
    "meta/muse-ember-1.1:free",
    "nvidia/nemotron-3.5-super-vl:free",
)
TaskStatus = Literal["queued", "running", "completed", "failed", "cancelled", "outcome_unknown"]
Workflow = Literal[
    "explore", "plan", "requirements", "implement", "investigate", "test", "review", "document"
]
AttemptStatus = Literal[
    "PENDING", "SUBMITTED", "SUCCEEDED", "FAILED", "OUTCOME_UNKNOWN", "CANCELLED"
]
ActionStatus = Literal[
    "PROPOSED",
    "APPROVED",
    "REJECTED",
    "RUNNING",
    "SUCCEEDED",
    "FAILED",
    "CANCELLED",
    "OUTCOME_UNKNOWN",
]


class TaskSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: UUID
    workspace_id: UUID
    prompt: str = Field(min_length=1, max_length=100_000)
    context: str = Field(default="", max_length=200_000)
    workflow: Workflow = "plan"
    provider_id: Literal["openrouter"] = "openrouter"
    model_id: str
    provider_credential: SecretStr
    priority: int = Field(default=0, ge=-10, le=10)
    scheduled_at: datetime | None = None

    @field_validator("prompt")
    @classmethod
    def prompt_must_have_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("A task prompt is required.")
        return value

    @field_validator("model_id")
    @classmethod
    def model_must_be_enabled(cls, value: str) -> str:
        if value not in OPENROUTER_MODEL_IDS:
            raise ValueError("The selected model is not enabled for Orbit tasks.")
        return value


class TaskMessageSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: UUID
    provider_id: Literal["openrouter"] = "openrouter"
    model_id: str
    content: str = Field(min_length=1, max_length=100_000)
    context: str = Field(default="", max_length=200_000)
    workflow: Workflow = "implement"
    provider_credential: SecretStr

    @field_validator("content")
    @classmethod
    def content_must_have_text(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("A task message is required.")
        return value

    @field_validator("model_id")
    @classmethod
    def model_must_be_enabled(cls, value: str) -> str:
        if value not in OPENROUTER_MODEL_IDS:
            raise ValueError("The selected model is not enabled for Orbit tasks.")
        return value


class ResumeAttemptSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    provider_credential: SecretStr


class RetryAttemptSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: UUID
    provider_id: Literal["openrouter"] = "openrouter"
    model_id: str
    provider_credential: SecretStr
    confirm_retry: bool = False
    confirm_unknown_outcome: bool = False

    @field_validator("model_id")
    @classmethod
    def model_must_be_enabled(cls, value: str) -> str:
        if value not in OPENROUTER_MODEL_IDS:
            raise ValueError("The selected model is not enabled for Orbit tasks.")
        return value


class AgentActionResultSubmission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["SUCCEEDED", "FAILED", "CANCELLED", "OUTCOME_UNKNOWN"]
    exit_code: int | None = None
    stdout: str = Field(default="", max_length=100_000)
    stderr: str = Field(default="", max_length=100_000)
    detail: str = Field(default="", max_length=2000)
    provider_credential: SecretStr | None = None


class TaskMessageView(BaseModel):
    id: UUID
    sequence: int
    role: Literal["user", "assistant"]
    content: str
    provider_id: str | None
    model_id: str | None
    attempt_id: UUID | None
    workflow: Workflow
    context: str
    created_at: datetime


class ProviderAttemptView(BaseModel):
    request_id: UUID
    provider_id: str
    model_id: str
    status: AttemptStatus
    priority: int
    scheduled_at: datetime | None
    retry_of_request_id: UUID | None
    error_code: str | None
    error_message: str | None
    created_at: datetime
    updated_at: datetime


class TaskEventView(BaseModel):
    id: int
    task_id: UUID
    event_type: str
    payload: dict[str, object]
    created_at: datetime


class TaskActionView(BaseModel):
    id: UUID
    task_id: UUID
    message_id: UUID
    kind: Literal["file_changes", "command"]
    status: ActionStatus
    payload: dict[str, object]
    result: dict[str, object] | None
    created_at: datetime
    updated_at: datetime


class TaskSummary(BaseModel):
    id: UUID
    title: str
    workspace_id: UUID
    status: TaskStatus
    created_at: datetime
    updated_at: datetime
    latest_model_id: str | None
    latest_provider_id: str | None
    latest_attempt_status: AttemptStatus | None


class TaskDetail(TaskSummary):
    context: str
    messages: list[TaskMessageView]
    attempts: list[ProviderAttemptView]
    actions: list[TaskActionView]
