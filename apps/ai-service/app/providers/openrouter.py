from __future__ import annotations

import json
from collections.abc import AsyncIterator, Sequence
from urllib.parse import urljoin

import httpx

from app.providers.base import ProviderError, ProviderMessage

OPENROUTER_MODELS = {
    "meta/muse-ember-1.1:free",
    "nvidia/nemotron-3.5-super-vl:free",
}


class OpenRouterProvider:
    provider_id = "openrouter"

    def __init__(
        self,
        *,
        base_url: str = "https://openrouter.ai/api/v1",
        timeout_seconds: float = 90.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/") + "/"
        self.timeout_seconds = timeout_seconds
        self.transport = transport

    def supports_model(self, model_id: str) -> bool:
        return model_id in OPENROUTER_MODELS

    async def stream(
        self,
        *,
        model_id: str,
        credential: str,
        messages: Sequence[ProviderMessage],
        request_id: str,
    ) -> AsyncIterator[str]:
        if not self.supports_model(model_id):
            raise ProviderError(
                "UNSUPPORTED_MODEL",
                "The requested OpenRouter model is not enabled in Orbit.",
                outcome_unknown=False,
            )
        timeout = httpx.Timeout(self.timeout_seconds, connect=min(10.0, self.timeout_seconds))
        headers = {
            "Authorization": f"Bearer {credential}",
            "Content-Type": "application/json",
            "X-Request-ID": request_id,
        }
        body = {
            "model": model_id,
            "messages": [
                {"role": message.role, "content": message.content} for message in messages
            ],
            "stream": True,
            "stream_options": {"include_usage": True},
        }
        try:
            async with httpx.AsyncClient(timeout=timeout, transport=self.transport) as client:
                async with client.stream(
                    "POST",
                    urljoin(self.base_url, "chat/completions"),
                    headers=headers,
                    json=body,
                ) as response:
                    if not response.is_success:
                        await response.aread()
                        rejected = 400 <= response.status_code < 500
                        raise ProviderError(
                            "PROVIDER_REJECTED" if rejected else "PROVIDER_HTTP_ERROR",
                            f"OpenRouter returned HTTP {response.status_code}.",
                            outcome_unknown=not rejected,
                        )
                    data_lines: list[str] = []
                    async for line in response.aiter_lines():
                        if line.startswith("data:"):
                            data_lines.append(line[5:].lstrip())
                        elif not line and data_lines:
                            data = "\n".join(data_lines)
                            data_lines.clear()
                            if data == "[DONE]":
                                return
                            text = from_chunk(data)
                            if text:
                                yield text
                    if data_lines:
                        data = "\n".join(data_lines)
                        if data != "[DONE]":
                            text = from_chunk(data)
                            if text:
                                yield text
        except ProviderError:
            raise
        except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout) as error:
            raise ProviderError(
                "PROVIDER_NOT_REACHED",
                "The OpenRouter connection was not established; the request was not submitted.",
                outcome_unknown=False,
            ) from error
        except (httpx.TimeoutException, httpx.TransportError) as error:
            raise ProviderError(
                "PROVIDER_OUTCOME_UNKNOWN",
                "The OpenRouter connection ended before Orbit could confirm the result.",
                outcome_unknown=True,
            ) from error
        except (json.JSONDecodeError, KeyError, TypeError, ValueError) as error:
            raise ProviderError(
                "INVALID_PROVIDER_RESPONSE",
                "OpenRouter returned an invalid streaming response.",
                outcome_unknown=True,
            ) from error


def from_chunk(data: str) -> str:
    chunk = json.loads(data)
    if "error" in chunk:
        raise ProviderError(
            "PROVIDER_STREAM_ERROR",
            "OpenRouter reported an error while streaming the response.",
            outcome_unknown=True,
        )
    choices = chunk.get("choices")
    if not choices:
        return ""
    delta = choices[0].get("delta", {})
    text = delta.get("content", "")
    if text is None:
        return ""
    if not isinstance(text, str):
        raise TypeError("Provider text chunks must be strings.")
    return text
