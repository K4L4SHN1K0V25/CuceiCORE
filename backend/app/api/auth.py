"""
Autenticación (`/auth/*`, docs/PropuestaBACKEND.md §4).

  POST /auth/login   código de 9 dígitos + contraseña → token de 8 h.
  GET  /auth/me      usuario del token.
  POST /auth/logout  revoca el token (core.auth_sessions.revoked_at).

Seguridad: hash Argon2id, mensaje genérico para código inexistente o
contraseña incorrecta, bitácora de intentos (core.login_attempts) y límite
de intentos fallidos por código.
"""
import ipaddress
import re
from datetime import timedelta

from fastapi import APIRouter, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import func, select

from app.core.clock import now
from app.core.deps import DB, CurrentUser, load_user
from app.core.errors import ApiError, error_body
from app.core.security import TOKEN_TTL, issue_token, verify_password
from app.models import AuthSession, LoginAttempt, User
from app.schemas.bodies import LoginBody

router = APIRouter(prefix="/auth", tags=["autenticación"])

#: Intentos fallidos permitidos por código en la ventana de tiempo.
MAX_FAILED_ATTEMPTS = 5
ATTEMPT_WINDOW = timedelta(minutes=15)


def _client_ip(request: Request) -> str | None:
    """IP del cliente si es una dirección válida (la columna es INET; un socket o nombre de host no lo es)."""
    host = request.client.host if request.client else None
    try:
        return str(ipaddress.ip_address(host)) if host else None
    except ValueError:
        return None


@router.post("/login", response_model=None)
def login(body: LoginBody, db: DB, request: Request) -> dict | JSONResponse:
    """Valida las credenciales y emite el token (`{ accessToken, expiresIn, user }`)."""
    code = body.code.strip()
    if not re.fullmatch(r"\d{9}", code):
        raise ApiError(422, "Revisa los campos marcados.", {"code": ["El código debe tener exactamente 9 dígitos numéricos."]})
    ip = _client_ip(request)

    # Límite por código (no por IP: todas las peticiones llegan desde el servidor de Next.js).
    failed = db.scalar(select(func.count()).select_from(LoginAttempt).where(
        LoginAttempt.user_code == code, LoginAttempt.succeeded.is_(False), LoginAttempt.attempted_at > now() - ATTEMPT_WINDOW,
    ))
    if failed >= MAX_FAILED_ATTEMPTS:
        raise ApiError(429, "Demasiados intentos fallidos. Espera unos minutos e inténtalo de nuevo.")

    user = db.get(User, code)
    ok = verify_password(user.password_hash if user else None, body.password) and user.is_active
    loaded = load_user(db, code) if ok else None
    db.add(LoginAttempt(user_code=code, ip=ip, succeeded=loaded is not None))
    if loaded is None:
        # Se responde sin lanzar excepción para que la transacción confirme el intento fallido.
        return JSONResponse(error_body("Código o contraseña incorrectos."), status_code=401)

    user, roles, department = loaded
    issued = issue_token(code, roles)
    db.add(AuthSession(
        jti=issued.jti, user_code=code, issued_at=issued.issued_at, expires_at=issued.expires_at, ip=ip,
        user_agent=(request.headers.get("user-agent") or "")[:300] or None,
    ))
    return {
        "accessToken": issued.token,
        "expiresIn": int(TOKEN_TTL.total_seconds()),
        "user": {"code": user.code, "name": user.name, "email": user.email or "", "roles": roles, "department": department},
    }


@router.get("/me")
def me(user: CurrentUser) -> dict:
    """`User` del token (se reconstruye en cada petición)."""
    return user.as_json()


@router.post("/logout", status_code=204)
def logout(user: CurrentUser, db: DB) -> Response:
    """Revoca el token actual: deja de servir aunque no haya expirado."""
    db.get(AuthSession, user.jti).revoked_at = now()
    return Response(status_code=204)
