"""
`GET /api/v1/health`: estado de la API y de su conexión a PostgreSQL.

Lo usa el HEALTHCHECK de la imagen (backend/Dockerfile) y sirve para
comprobar a mano que la API está arriba. No requiere sesión.
"""
from fastapi import APIRouter
from sqlalchemy import text

from app.core.errors import ApiError
from app.db.session import engine

router = APIRouter(tags=["salud"])


@router.get("/health")
def health() -> dict:
    """Responde 200 si la base contesta `SELECT 1`; si no, 503."""
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
    except Exception as exc:
        raise ApiError(503, "La base de datos no está disponible.") from exc
    return {"status": "ok", "database": "ok"}
