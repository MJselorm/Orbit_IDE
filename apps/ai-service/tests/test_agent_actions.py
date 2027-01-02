from __future__ import annotations

import json

import pytest
from pydantic import ValidationError

from app.schemas.agent_actions import (
    AGENT_ACTION_PREFIX,
    AgentActionEnvelope,
    parse_agent_action,
)


def test_parses_a_valid_file_change_proposal() -> None:
    envelope = {
        "message": "I propose adding this file.",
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

    message, action = parse_agent_action(AGENT_ACTION_PREFIX + json.dumps(envelope))

    assert message == "I propose adding this file."
    assert action["kind"] == "file_changes"
    assert action["changes"][0]["path"] == "src/new.py"


@pytest.mark.parametrize(
    "path",
    ["../outside.py", ".env", "secrets/token.txt", "src/private.key", "C:\\outside.py"],
)
def test_rejects_protected_or_out_of_workspace_file_paths(path: str) -> None:
    with pytest.raises(ValidationError):
        AgentActionEnvelope.model_validate(
            {
                "message": "Proposed change.",
                "action": {
                    "kind": "file_changes",
                    "reason": "Test unsafe path validation.",
                    "summary": "Unsafe proposal.",
                    "changes": [
                        {
                            "path": path,
                            "operation": "create",
                            "content": "unsafe",
                        }
                    ],
                },
            }
        )


def test_package_script_command_requires_visible_script_contents() -> None:
    command = {
        "message": "I propose running the test script.",
        "action": {
            "kind": "command",
            "reason": "Run the focused tests.",
            "command": "npm run test:focused",
            "cwd": "",
        },
    }

    with pytest.raises(ValidationError, match="script contents"):
        AgentActionEnvelope.model_validate(command)

    command["action"]["script_contents"] = "node --test tests/focused.test.cjs"
    parsed = AgentActionEnvelope.model_validate(command)
    assert parsed.action.command == "npm run test:focused"
