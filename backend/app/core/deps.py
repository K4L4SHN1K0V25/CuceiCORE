"""
Dependencias comunes de los endpoints (FastAPI `Depends`).

    DB           Sesión de base con UNA transacción por petición: commit si
                 el endpoint termina bien, rollback si lanza una excepción.
                 `scope="function"` hace el commit ANTES de enviar la
                 respuesta, así el frontend nunca lee datos sin confirmar.
    CurrentUser  Usuario del token `Authorization: Bearer` (401 si falta,
                 es inválido, expiró o fue revocado).
    require_role Exige un rol (403 si el usuario no lo tiene).
"""
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Header
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.clock import now
from app.core.errors import ApiError
from app.core.security import decode_token
from app.db.session import SessionLocal
from app.models import AuthSession, StudentProfile, User, UserRole

#: Orden de los roles secundarios (el principal va siempre primero).
_ROLE_ORDER = ("alumno", "profesor", "admin")


def get_db() -> Iterator[Session]:
    """Abre la sesión con su transacción; `begin()` confirma o revierte al salir."""
    with SessionLocal.begin() as session:
        yield session


DB = Annotated[Session, Depends(get_db, scope="function")]


@dataclass(frozen=True)
class AuthUser:
    """Usuario autenticado (tipo `User` del frontend) + el `jti` de su token."""

    code: str
    name: str
    email: str
    roles: list[str]
    department: str
    jti: str

    def as_json(self) -> dict:
        """Forma del tipo `User` de `frontend/src/types/user.ts`."""
        return {"code": self.code, "name": self.name, "email": self.email, "roles": self.roles, "department": self.department}


def load_user(db: Session, code: str) -> tuple[User, list[str], str] | None:
    """
    Persona con acceso (activa y con contraseña), sus roles (principal
    primero) y su `department`: el área de adscripción o, para los alumnos
    sin área, el nombre de su carrera.
    """
    user = db.get(User, code)
    if user is None or not user.is_active or user.password_hash is None:
        return None
    rows = db.execute(select(UserRole.role, UserRole.is_primary).where(UserRole.user_code == code)).all()
    primary = [r.role for r in rows if r.is_primary]
    roles = primary + [r for r in _ROLE_ORDER if r not in primary and any(x.role == r for x in rows)]
    if user.area is not None:
        department = user.area.name
    else:
        profile = db.get(StudentProfile, code)
        department = profile.career.name if profile else ""
    return user, roles, department


def current_user(db: DB, authorization: Annotated[str | None, Header()] = None) -> AuthUser:
    """Valida el token y reconstruye el usuario en cada petición (los cambios de rol se ven al momento)."""
    token = authorization.removeprefix("Bearer ").strip() if authorization else ""
    payload = decode_token(token) if token else None
    if payload is None:
        raise ApiError(401, "Tu sesión no es válida o expiró. Inicia sesión de nuevo.")
    session = db.get(AuthSession, payload["jti"])
    if session is None or session.revoked_at is not None or session.expires_at <= now() or session.user_code != payload["sub"]:
        raise ApiError(401, "Tu sesión no es válida o expiró. Inicia sesión de nuevo.")
    loaded = load_user(db, payload["sub"])
    if loaded is None:
        raise ApiError(401, "Tu cuenta no tiene acceso a la plataforma.")
    user, roles, department = loaded
    return AuthUser(user.code, user.name, user.email or "", roles, department, payload["jti"])


CurrentUser = Annotated[AuthUser, Depends(current_user)]


def require_role(role: str):
    """Dependencia que exige el rol indicado: `user: AuthUser = Depends(require_role("admin"))`."""

    def dependency(user: CurrentUser) -> AuthUser:
        if role not in user.roles:
            raise ApiError(403, "No tienes permiso para realizar esta acción.")
        return user

    return dependency


Alumno = Annotated[AuthUser, Depends(require_role("alumno"))]
Profesor = Annotated[AuthUser, Depends(require_role("profesor"))]
Admin = Annotated[AuthUser, Depends(require_role("admin"))]


def audit_as(db: Session, code: str) -> None:
    """
    Firma los cambios de calificación de la transacción: los triggers de
    auditoría (`core.grade_audit`) leen `app.user_code`. Se llama antes de
    tocar `lms.submissions.grade` o `acad.kardex_entries.grade`.
    """
    db.execute(text("SELECT set_config('app.user_code', :code, true)"), {"code": code})
