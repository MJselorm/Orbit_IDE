from __future__ import annotations

import json
import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator, model_validator

AGENT_ACTION_PREFIX = "ORBIT_AGENT_ACTION_V1\n"


class FileChangeProposal(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str = Field(min_length=1, max_length=500)
    operation: Literal["create", "modify"]
    original_content: str | None = Field(default=None, max_length=20_000)
    content: str = Field(max_length=20_000)

    @field_validator("path")
    @classmethod
    def validate_path(cls, value: str) -> str:
        normalized = value.replace("\\", "/")
        segments = normalized.split("/")
        lower_segments = [segment.lower() for segment in segments]
        if (
            normalized.startswith("/")
            or re.match(r"^[a-zA-Z]:", normalized)
            or any(segment in {"", ".", ".."} for segment in segments)
            or any(
                segment in {".git", "node_modules", ".venv", "secrets", "credentials"}
                or segment.startswith(".env")
                for segment in lower_segments
            )
            or re.search(r"\.(?:pem|key|p12|pfx)$", normalized, re.IGNORECASE)
        ):
            raise ValueError("The proposed file path is outside the permitted workspace scope.")
        return normalized

    @model_validator(mode="after")
    def validate_original(self) -> FileChangeProposal:
        if self.operation == "create" and self.original_content is not None:
            raise ValueError("New files must not include original content.")
        if self.operation == "modify" and self.original_content is None:
            raise ValueError("Modified files require their exact original content.")
        return self


class FileChangesAction(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal["file_changes"]
    reason: str = Field(min_length=1, max_length=1000)
    summary: str = Field(min_length=1, max_length=1000)
    changes: list[FileChangeProposal] = Field(min_length=1, max_length=10)

    @model_validator(mode="after")
    def validate_changes(self) -> FileChangesAction:
        paths = [change.path.casefold() for change in self.changes]
        if len(set(paths)) != len(paths):
            raise ValueError("A file change proposal cannot contain duplicate paths.")
        total_size = sum(len(change.content) for change in self.changes)
        if total_size > 40_000:
            raise ValueError("The combined file change proposal exceeds its size limit.")
        return self


class CommandAction(BaseModel):
    model_config = ConfigDict(extra="forbid")

    kind: Literal["command"]
    reason: str = Field(min_length=1, max_length=1000)
    command: str = Field(min_length=1, max_length=8000)
    cwd: str = Field(default="", max_length=500)
    script_contents: str | None = Field(default=None, max_length=40_000)

    @field_validator("command")
    @classmethod
    def validate_command(cls, value: str) -> str:
        if not value.strip() or "\x00" in value:
            raise ValueError("The proposed command is invalid.")
        return value

    @field_validator("cwd")
    @classmethod
    def validate_working_directory(cls, value: str) -> str:
        normalized = value.replace("\\", "/")
        segments = normalized.split("/")
        if (
            normalized.startswith("/")
            or re.match(r"^[a-zA-Z]:", normalized)
            or any(segment == ".." for segment in segments)
            or "\x00" in normalized
        ):
            raise ValueError("The proposed working directory must stay inside the workspace.")
        return normalized

    @model_validator(mode="after")
    def require_visible_package_script(self) -> CommandAction:
        invokes_package_script = re.search(
            r"\b(?:npm|pnpm|yarn)\s+(?:run\s+\S+|test|build|start|serve)\b",
            self.command,
            re.IGNORECASE,
        )
        if invokes_package_script and not self.script_contents:
            raise ValueError("Package script contents must be included for user review.")
        return self


AgentActionProposal = Annotated[
    FileChangesAction | CommandAction,
    Field(discriminator="kind"),
]
_ACTION_ADAPTER = TypeAdapter(AgentActionProposal)


class AgentActionEnvelope(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: str = Field(min_length=1, max_length=100_000)
    action: AgentActionProposal


def parse_agent_action(content: str) -> tuple[str, dict[str, object]] | None:
    if not content.startswith(AGENT_ACTION_PREFIX):
        return None
    envelope = AgentActionEnvelope.model_validate(json.loads(content[len(AGENT_ACTION_PREFIX) :]))
    return envelope.message, envelope.action.model_dump(mode="json")
