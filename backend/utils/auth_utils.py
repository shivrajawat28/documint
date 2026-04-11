from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.database.db import get_user_by_id


SECRET_KEY = os.getenv("DOCUMINT_JWT_SECRET", "documint-local-dev-secret")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("DOCUMINT_TOKEN_EXPIRE_MINUTES", "120"))
security = HTTPBearer(auto_error=False)


def normalize_role(role: str | None) -> str:
    normalized = str(role or "").strip().lower()
    return "admin" if normalized in {"admin", "administrator", "administrative"} else normalized


def hash_password(password: str, salt: str | None = None) -> str:
    salt_value = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_value.encode("utf-8"), 310000)
    encoded = base64.b64encode(digest).decode("utf-8")
    return f"{salt_value}${encoded}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt, encoded_hash = stored_hash.split("$", 1)
    except ValueError:
        return False
    comparison_hash = hash_password(password, salt).split("$", 1)[1]
    return hmac.compare_digest(encoded_hash, comparison_hash)


def create_access_token(subject: str, expires_minutes: int | None = None) -> str:
    expire_at = datetime.now(timezone.utc) + timedelta(
        minutes=expires_minutes or ACCESS_TOKEN_EXPIRE_MINUTES
    )
    payload = {"sub": subject, "exp": expire_at}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
) -> dict[str, Any]:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
        )
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload.get("sub", 0))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
        ) from exc
    user = get_user_by_id(user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user could not be found.",
        )
    return user


def require_admin(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if normalize_role(current_user.get("role")) != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges are required for this action.",
        )
    return current_user


def require_roles(*allowed_roles: str):
    def _resolver(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
        normalized_allowed_roles = {normalize_role(role) for role in allowed_roles}
        if normalize_role(current_user.get("role")) not in normalized_allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action.",
            )
        return current_user

    return _resolver
