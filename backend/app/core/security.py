"""
Contraseñas y token de sesión.

  - Contraseñas: Argon2id en formato PHC (`$argon2id$...`), el mismo con que
    el seed llena `core.users.password_hash`.
  - Token: JWT HS256 firmado con SESSION_SECRET. El proxy de Next.js lo
    verifica con la misma clave (`frontend/src/lib/auth/session-token.ts`),
    por eso lleva exactamente `sub` (código) y `roles` (rol principal
    primero), más `iat`, `exp` y `jti` (para revocarlo en `core.auth_sessions`).
"""
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from app.core.clock import now
from app.core.config import get_settings

#: Duración del token: 8 h, igual que la cookie del frontend.
TOKEN_TTL = timedelta(hours=8)

_hasher = PasswordHasher()
# Hash de relleno: si el código no existe se verifica contra él, así la
# respuesta tarda lo mismo y no revela qué códigos existen.
_DUMMY_HASH = _hasher.hash("cuceicore-relleno")


def hash_password(password: str) -> str:
    """Hash Argon2id de una contraseña nueva."""
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    """True si la contraseña corresponde al hash (False también si no hay hash)."""
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


@dataclass(frozen=True)
class IssuedToken:
    """Token firmado con los datos que se registran en `core.auth_sessions`."""

    token: str
    jti: uuid.UUID
    issued_at: datetime
    expires_at: datetime


def issue_token(code: str, roles: list[str]) -> IssuedToken:
    """Firma un token nuevo para el usuario."""
    issued_at = now().replace(microsecond=0)
    expires_at = issued_at + TOKEN_TTL
    jti = uuid.uuid4()
    payload = {"sub": code, "roles": roles, "iat": issued_at, "exp": expires_at, "jti": str(jti)}
    token = jwt.encode(payload, get_settings().jwt_secret, algorithm="HS256")
    return IssuedToken(token, jti, issued_at, expires_at)


def decode_token(token: str) -> dict | None:
    """Payload de un token válido (firma, expiración y claims mínimos) o None."""
    try:
        payload = jwt.decode(
            token,
            get_settings().jwt_secret,
            algorithms=["HS256"],
            options={"require": ["sub", "exp", "jti"]},
        )
        uuid.UUID(payload["jti"])
    except (jwt.PyJWTError, ValueError):
        return None
    return payload
