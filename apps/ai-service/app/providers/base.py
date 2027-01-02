from __future__ import annotations

from collections.abc import AsyncIterator, Sequence
from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class ProviderMessage:
    role: str
    content: str


class ProviderError(Exception):
    def __init__(
        self,
        code: str,
        message: str,
        *,
        outcome_unknown: bool,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.outcome_unknown = outcome_unknown


class ModelProvider(Protocol):
    provider_id: str

    def supports_model(self, model_id: str) -> bool: ...

    def stream(
        self,
        *,
        model_id: str,
        credential: str,
        messages: Sequence[ProviderMessage],
        request_id: str,
    ) -> AsyncIterator[str]: ...
