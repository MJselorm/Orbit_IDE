from __future__ import annotations

import time
from uuid import uuid4

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


class FakeProvider:
    provider_id = "openrouter"

    def __init__(self) -> None:
        self.calls: list[dict[str, object]] = []

    def supports_model(self, model_id: str) -> bool:
        return model_id in {
            "meta/muse-ember-1.1:free",
            "nvidia/nemotron-3.5-super-vl:free",
        }

    async def stream(self, *, model_id, credential, messages, request_id):
        self.calls.append(
            {
                "model_id": model_id,
                "credential": credential,
                "messages": list(messages),
                "request_id": request_id,
            }
        )
        yield "A response from the Python service."


def wait_for_completed(client: TestClient, task_id: str, token: str) -> dict:
    for _ in range(200):
        response = client.get(
            f"/api/v1/tasks/{task_id}", headers={"Authorization": f"Bearer {token}"}
        )
        response.raise_for_status()
        task = response.json()
        if task["status"] == "completed":
            return task
        time.sleep(0.01)
    raise AssertionError(f"Task did not complete: {task}")


def test_authenticated_api_creates_resumes_and_deletes_persisted_tasks(tmp_path) -> None:
    token = "local-test-token-that-is-at-least-32-characters"
    database_path = tmp_path / "agent-api.sqlite3"
    settings = Settings(
        database_url=f"sqlite:///{database_path}",
        api_token=token,
        principal_id="local-desktop-test",
    )
    provider = FakeProvider()
    app = create_app(settings=settings, provider=provider, run_migrations=False)

    with TestClient(app) as client:
        unauthorized = client.get("/api/v1/health")
        assert unauthorized.status_code == 401, unauthorized.text
        disallowed_origin = client.get(
            "/api/v1/health",
            headers={"Authorization": f"Bearer {token}", "Origin": "https://example.com"},
        )
        assert disallowed_origin.status_code == 403
        auth = {"Authorization": f"Bearer {token}"}
        assert client.get("/api/v1/health", headers=auth).json() == {
            "status": "ok",
            "api_version": "v1",
        }
        models = client.get("/api/v1/providers", headers=auth).json()[0]["models"]
        assert {model["id"] for model in models} == {
            "meta/muse-ember-1.1:free",
            "nvidia/nemotron-3.5-super-vl:free",
        }

        request_id = str(uuid4())
        submission = {
            "request_id": request_id,
            "workspace_id": str(uuid4()),
            "prompt": "First task turn",
            "context": "Only the user-selected context.",
            "provider_id": "openrouter",
            "model_id": "meta/muse-ember-1.1:free",
            "provider_credential": "never-persist-this-api-key",
        }
        created_response = client.post("/api/v1/tasks", headers=auth, json=submission)
        assert created_response.status_code == 202
        created = created_response.json()
        assert "never-persist-this-api-key" not in created_response.text
        task = wait_for_completed(client, created["id"], token)
        assert task["context"] == "Only the user-selected context."
        assert task["messages"][-1]["model_id"] == "meta/muse-ember-1.1:free"

        followup = client.post(
            f"/api/v1/tasks/{created['id']}/messages",
            headers=auth,
            json={
                "request_id": str(uuid4()),
                "provider_id": "openrouter",
                "model_id": "nvidia/nemotron-3.5-super-vl:free",
                "content": "Continue with another model.",
                "provider_credential": "second-ephemeral-key",
            },
        )
        assert followup.status_code == 202
        resumed = wait_for_completed(client, created["id"], token)
        assert [message["role"] for message in resumed["messages"]] == [
            "user",
            "assistant",
            "user",
            "assistant",
        ]
        assert resumed["messages"][-1]["model_id"] == "nvidia/nemotron-3.5-super-vl:free"
        assert provider.calls[1]["messages"][-3].content == "First task turn"
        assert provider.calls[1]["messages"][-2].content == "A response from the Python service."
        assert provider.calls[1]["credential"] == "second-ephemeral-key"

        events = client.get(f"/api/v1/tasks/{created['id']}/events", headers=auth).json()
        assert any(item["event_type"] == "task.completed" for item in events)
        assert any(item["event_type"] == "task.status_changed" for item in events)
        assert any(item["event_type"] == "provider.attempt_status_changed" for item in events)
        assert all(item["task_id"] == created["id"] for item in events)
        assert all("task_id" in item["payload"] for item in events)
        assert all("credential" not in item["payload"] for item in events)

        listed = client.get("/api/v1/tasks", headers=auth).json()
        assert len(listed) == 1
        assert listed[0]["title"] == "First task turn"
        deleted = client.delete(f"/api/v1/tasks/{created['id']}", headers=auth)
        assert deleted.status_code == 204
        assert client.get(f"/api/v1/tasks/{created['id']}", headers=auth).status_code == 404

    stored_bytes = database_path.read_bytes()
    assert b"never-persist-this-api-key" not in stored_bytes
    assert b"second-ephemeral-key" not in stored_bytes
