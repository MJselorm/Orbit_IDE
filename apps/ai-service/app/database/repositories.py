from __future__ import annotations

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.models import Task, TaskEvent


class TaskRepository:
    """Persistence boundary for principal-scoped task history reads."""

    def __init__(self, session: Session, principal_id: str) -> None:
        self.session = session
        self.principal_id = principal_id

    def get(self, task_id: str) -> Task | None:
        return self.session.scalar(
            select(Task).where(Task.id == task_id, Task.principal_id == self.principal_id)
        )

    def list(
        self, *, workspace_id: str | None, before: datetime | None, limit: int
    ) -> list[Task]:
        query = select(Task).where(Task.principal_id == self.principal_id)
        if workspace_id:
            query = query.where(Task.workspace_id == workspace_id)
        if before:
            query = query.where(Task.updated_at < before)
        return list(self.session.scalars(query.order_by(Task.updated_at.desc()).limit(limit)))

    def events(self, task_id: str, *, after: int, limit: int) -> list[TaskEvent]:
        return list(
            self.session.scalars(
                select(TaskEvent)
                .where(TaskEvent.task_id == task_id, TaskEvent.id > after)
                .order_by(TaskEvent.id)
                .limit(limit)
            )
        )
