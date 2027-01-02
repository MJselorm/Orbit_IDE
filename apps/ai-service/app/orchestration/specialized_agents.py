from __future__ import annotations

from typing import Final

AgentRole = str

SPECIALIZED_AGENTS: Final[dict[str, dict[str, str]]] = {
    "planner": {
        "workflow": "plan",
        "label": "Planner Agent",
        "instruction": "Produce an ordered implementation plan and verifiable acceptance criteria.",
    },
    "developer": {
        "workflow": "implement",
        "label": "Developer Agent",
        "instruction": "Implement the requested change through reviewable, approved actions.",
    },
    "testing": {
        "workflow": "test",
        "label": "Testing Agent",
        "instruction": "Generate or run focused verification and report concrete test evidence.",
    },
    "reviewer": {
        "workflow": "review",
        "label": "Reviewer Agent",
        "instruction": "Review supplied code for concrete defects prioritized by severity.",
    },
    "documentation": {
        "workflow": "document",
        "label": "Documentation Agent",
        "instruction": "Produce or update accurate documentation using reviewable file changes.",
    },
}

ROLE_DEPENDENCIES: Final[dict[str, tuple[str, ...]]] = {
    "plan": ("requirements",),
    "implement": ("plan",),
    "test": ("implement",),
    "review": ("implement", "test"),
    "document": ("review",),
}

ALLOWED_HANDOFFS: Final[set[tuple[str, str]]] = {
    ("plan", "implement"),
    ("requirements", "plan"),
    ("implement", "test"),
    ("implement", "review"),
    ("test", "review"),
    ("review", "implement"),
    ("review", "document"),
    ("implement", "document"),
    ("explore", "plan"),
    ("explore", "implement"),
    ("explore", "review"),
}


def build_coordination_record(
    previous_workflow: str,
    next_workflow: str,
    unresolved_action_statuses: tuple[str, ...] = (),
) -> dict[str, object]:
    dependencies = list(ROLE_DEPENDENCIES.get(next_workflow, ()))
    handoff_required = previous_workflow != next_workflow
    handoff_allowed = (
        not handoff_required
        or (previous_workflow, next_workflow) in ALLOWED_HANDOFFS
    )
    conflicts = []
    if unresolved_action_statuses:
        conflicts.append(
            "A workflow handoff cannot replace an unresolved approved or running action."
        )
    if handoff_required and not handoff_allowed:
        conflicts.append(
            f"Handoff from {previous_workflow} to {next_workflow} is not in the approved role sequence."
        )
    return {
        "handoff": handoff_required,
        "from_workflow": previous_workflow,
        "to_workflow": next_workflow,
        "dependencies": dependencies,
        "conflicts": conflicts,
    }


def workflow_role(workflow: str) -> AgentRole:
    for role, definition in SPECIALIZED_AGENTS.items():
        if definition["workflow"] == workflow:
            return role
    return "developer"


def role_instruction(workflow: str) -> str:
    role = workflow_role(workflow)
    definition = SPECIALIZED_AGENTS[role]
    return (
        f"Active specialized role: {definition['label']}.\n"
        f"Role objective: {definition['instruction']}\n"
        "The role must use the central task manager, tool registry, and approval system."
    )
