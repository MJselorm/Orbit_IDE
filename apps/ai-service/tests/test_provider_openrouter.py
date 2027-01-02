from __future__ import annotations

import asyncio

import httpx
import pytest

from app.providers.base import ProviderError, ProviderMessage
from app.providers.openrouter import OpenRouterProvider


def test_openrouter_streams_model_output_and_sends_request_correlation() -> None:
    captured: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        captured.append(request)
        return httpx.Response(
            200,
            headers={"content-type": "text/event-stream"},
            content=(
                b'data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n'
                b'data: {"choices":[{"delta":{"content":" world"}}]}\n\n'
                b"data: [DONE]\n\n"
            ),
        )

    provider = OpenRouterProvider(transport=httpx.MockTransport(handle))

    async def collect() -> list[str]:
        return [
            item
            async for item in provider.stream(
                model_id="meta/muse-ember-1.1:free",
                credential="ephemeral-test-credential",
                messages=[ProviderMessage("user", "Hi")],
                request_id="request-123",
            )
        ]

    assert asyncio.run(collect()) == ["Hello", " world"]
    assert len(captured) == 1
    assert captured[0].url == "https://openrouter.ai/api/v1/chat/completions"
    assert captured[0].headers["authorization"] == "Bearer ephemeral-test-credential"
    assert captured[0].headers["x-request-id"] == "request-123"
    assert captured[0].read() == (
        b'{"model":"meta/muse-ember-1.1:free","messages":[{"role":"user","content":"Hi"}],'
        b'"stream":true,"stream_options":{"include_usage":true}}'
    )


def test_openrouter_rejects_bad_credentials_without_persisting_provider_detail() -> None:
    def handle(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"error": {"message": "secret echoed by provider"}})

    provider = OpenRouterProvider(transport=httpx.MockTransport(handle))

    async def collect() -> None:
        async for _ in provider.stream(
            model_id="meta/muse-ember-1.1:free",
            credential="ephemeral-test-credential",
            messages=[ProviderMessage("user", "Hi")],
            request_id="request-401",
        ):
            pass

    with pytest.raises(ProviderError) as caught:
        asyncio.run(collect())
    assert caught.value.code == "PROVIDER_REJECTED"
    assert caught.value.outcome_unknown is False
    assert "secret echoed by provider" not in str(caught.value)
    assert "ephemeral-test-credential" not in str(caught.value)


def test_provider_does_not_retry_a_model_that_is_not_allowlisted() -> None:
    provider = OpenRouterProvider()

    async def collect() -> None:
        async for _ in provider.stream(
            model_id="unlisted/model",
            credential="ephemeral-test-credential",
            messages=[ProviderMessage("user", "Hi")],
            request_id="request-invalid-model",
        ):
            pass

    with pytest.raises(ProviderError) as caught:
        asyncio.run(collect())
    assert caught.value.code == "UNSUPPORTED_MODEL"
    assert caught.value.outcome_unknown is False
