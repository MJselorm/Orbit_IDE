from __future__ import annotations

import secrets
from collections.abc import Callable
from urllib.parse import urlparse

from fastapi import HTTPException, Request, status

from app.core.config import Settings


def local_client_auth(settings: Settings) -> Callable[[Request], str]:
    async def require_local_client(request: Request) -> str:
        origin = request.headers.get("origin")
        if origin:
            parsed_origin = urlparse(origin)
            if (
                parsed_origin.scheme not in {"http", "https"}
                or parsed_origin.hostname not in {"127.0.0.1", "localhost"}
            ):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={
                        "code": "ORIGIN_NOT_ALLOWED",
                        "message": "Only loopback local origins may call the agent service.",
                    },
                )
        authorization = request.headers.get("authorization", "")
        scheme, separator, supplied_token = authorization.partition(" ")
        if (
            not separator
            or scheme.lower() != "bearer"
            or not secrets.compare_digest(supplied_token, settings.api_token)
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "code": "AUTHENTICATION_REQUIRED",
                    "message": "A valid local client token is required.",
                },
                headers={"WWW-Authenticate": "Bearer"},
            )
        return settings.principal_id

    return require_local_client
