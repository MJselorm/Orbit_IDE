from app.orchestration.specialized_agents import (
    SPECIALIZED_AGENTS,
    build_coordination_record,
    role_instruction,
    workflow_role,
)


def test_specialized_agents_use_centralized_role_contract() -> None:
    assert set(SPECIALIZED_AGENTS) == {
        "planner",
        "developer",
        "testing",
        "reviewer",
        "documentation",
    }
    assert workflow_role("plan") == "planner"
    assert workflow_role("implement") == "developer"
    assert workflow_role("test") == "testing"
    assert workflow_role("review") == "reviewer"
    assert workflow_role("document") == "documentation"


def test_specialized_role_instruction_preserves_central_governance() -> None:
    instruction = role_instruction("test")
    assert "Testing Agent" in instruction
    assert "central task manager" in instruction
    assert "tool registry" in instruction
    assert "approval system" in instruction


def test_role_handoff_records_dependencies_and_conflicts() -> None:
    implement = build_coordination_record("plan", "implement")
    assert implement["handoff"] is True
    assert implement["dependencies"] == ["plan"]
    assert implement["conflicts"] == []

    blocked = build_coordination_record("implement", "test", ("RUNNING",))
    assert blocked["conflicts"] == [
        "A workflow handoff cannot replace an unresolved approved or running action."
    ]

    invalid = build_coordination_record("test", "explore")
    assert invalid["conflicts"]
