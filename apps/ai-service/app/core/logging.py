from __future__ import annotations

import json
import logging
import sys
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

_STANDARD_RECORD_FIELDS = frozenset(logging.makeLogRecord({}).__dict__)
_SENSITIVE_FIELD_MARKERS = ("credential", "token", "secret", "password", "api_key")


class JsonFormatter(logging.Formatter):
    """Emit concise, machine-readable records while excluding secret-like fields."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
        }
        for key, value in record.__dict__.items():
            normalized_key = key.lower()
            if key in _STANDARD_RECORD_FIELDS or normalized_key.startswith("_"):
                continue
            if any(marker in normalized_key for marker in _SENSITIVE_FIELD_MARKERS):
                payload[key] = "[redacted]"
            elif _is_json_value(value):
                payload[key] = value
            else:
                payload[key] = str(value)
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str, separators=(",", ":"))


def _is_json_value(value: object) -> bool:
    return value is None or isinstance(value, (str, int, float, bool, list, tuple, Mapping))


def configure_structured_logging(level: str) -> logging.Logger:
    logger = logging.getLogger("orbit.agent")
    logger.setLevel(level.upper())
    logger.propagate = False
    if not any(getattr(handler, "_orbit_structured", False) for handler in logger.handlers):
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(JsonFormatter())
        handler._orbit_structured = True  # type: ignore[attr-defined]
        logger.addHandler(handler)
    return logger
