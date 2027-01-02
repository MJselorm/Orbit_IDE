"""Supabase token verification and database-backed authorization dependencies."""
from __future__ import annotations

from collections.abc import Callable
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.database.models import Assessment, AssessmentParticipant, User

bearer = HTTPBearer(auto_error=False)

def get_db(request: Request):
    session = request.app.state.session_factory()
    try: yield session
    finally: session.close()

def _unauthorized(message: str = "A valid Neon Auth access token is required.") -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"code": "AUTHENTICATION_REQUIRED", "message": message}, headers={"WWW-Authenticate": "Bearer"})

def verify_neon_token(settings: Settings, token: str) -> dict[str, object]:
    if not settings.neon_auth_base_url or not settings.neon_auth_jwks_url: raise _unauthorized("Neon Auth is not configured.")
    try:
        signing_key = PyJWKClient(settings.neon_auth_jwks_url).get_signing_key_from_jwt(token).key
        return jwt.decode(token, signing_key, algorithms=["EdDSA"], issuer=settings.neon_auth_base_url, options={"verify_aud": False})
    except jwt.PyJWTError as error:
        raise _unauthorized("The access token is invalid or expired.") from error

def current_user_dependency(settings: Settings) -> Callable:
    async def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
        if credentials is None or credentials.scheme.lower() != "bearer": raise _unauthorized()
        claims = verify_neon_token(settings, credentials.credentials)
        try: subject = str(UUID(str(claims["sub"])))
        except (KeyError, ValueError, TypeError) as error: raise _unauthorized("The token subject is invalid.") from error
        user = db.get(User, subject)
        if user is None: raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"code": "ACCOUNT_NOT_REGISTERED", "message": "No active application account matches this token."})
        if not user.is_active: raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "ACCOUNT_INACTIVE", "message": "This account is inactive."})
        return user
    return get_current_user

def require_admin(user: User = Depends(lambda: None)) -> User:
    # Route factories replace this placeholder with their configured dependency.
    if user is None or not user.is_admin: raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "ADMIN_REQUIRED", "message": "Administrator permission is required."})
    return user

def require_host(assessment: Assessment, user: User) -> Assessment:
    if assessment.host_id != user.id and not user.is_admin: raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "HOST_REQUIRED", "message": "Only the assessment host may perform this action."})
    return assessment

def require_participant(assessment: Assessment, user: User, db: Session) -> Assessment:
    if assessment.host_id == user.id or user.is_admin: return assessment
    participant = db.query(AssessmentParticipant).filter_by(assessment_id=assessment.id, user_id=user.id, status="joined").first()
    if participant is None: raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "ASSESSMENT_ACCESS_DENIED", "message": "You are not authorized for this assessment."})
    return assessment
