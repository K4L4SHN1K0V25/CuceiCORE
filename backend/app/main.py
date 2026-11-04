"""
Punto de entrada de la API de CuceiCORE (FastAPI).

    Local:  uvicorn app.main:app --reload        (desde backend/)
    Docker: servicio `backend` de docker-compose (puerto 8000)

Todas las rutas cuelgan de `/api/v1` (docs/PropuestaBACKEND.md §3). La
documentación interactiva queda en /docs mientras APP_ENV no sea production.
El contrato de endpoints es `frontend/src/lib/api/endpoints.ts`.
"""
import logging
import os
from pathlib import Path

from fastapi import APIRouter, FastAPI

from app.api import admin, auth, catalog, health, mail, me, teaching
from app.core.config import get_settings
from app.core.errors import register_error_handlers

settings = get_settings()

app = FastAPI(
    title="CuceiCORE API",
    version="0.1.0",
    # En producción no se publica la documentación interactiva.
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)
register_error_handlers(app)

# Router raíz de la versión 1; cada módulo (auth, me, teaching, admin...) se
# agrega aquí con `api_v1.include_router(...)`.
api_v1 = APIRouter(prefix="/api/v1")
for module in (health, auth, catalog, me, teaching, admin, mail):
    api_v1.include_router(module.router)
app.include_router(api_v1)


class RestoreRoutePrefix:
    """
    En Vercel (servicio `api` de vercel.json) la plataforma quita `/api/v1`
    antes de llamar a la app (VERCEL_SERVICE_ROUTE_PREFIX_STRIP=1); este
    middleware ASGI lo vuelve a poner para que coincidan las rutas de arriba.
    """

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and not scope["path"].startswith(api_v1.prefix):
            scope = {**scope, "path": api_v1.prefix + scope["path"]}
        await self.inner(scope, receive, send)


if os.getenv("VERCEL_SERVICE_ROUTE_PREFIX_STRIP"):
    app.add_middleware(RestoreRoutePrefix)


def migrate_and_seed() -> None:
    """
    En Vercel no hay servicio `db-migrate`: cada instancia, al arrancar, aplica
    las migraciones pendientes y siembra la base si está vacía (ambos pasos son
    idempotentes y casi instantáneos cuando ya no hay nada que hacer).
    shortcut: dos arranques simultáneos sobre una base vacía pueden chocar y uno
    falla (la siguiente petición ya funciona); usar un paso de despliegue si crece.
    """
    from alembic import command
    from alembic.config import Config

    from app.db.seed import seed

    command.upgrade(Config(str(Path(__file__).resolve().parents[1] / "alembic.ini")), "head")
    seed()
    # Solo producción: las vistas previas de otras ramas podrían compartir la misma base.
    if os.getenv("VERCEL_ENV") == "production":
        from app.db.sistema_vivo import load_if_missing

        try:
            load_if_missing()
        except Exception:
            # Son datos de demostración: si fallan, la API debe arrancar igual (el error queda en Logs).
            logging.getLogger(__name__).exception("No se pudo cargar el sistema vivo.")


if os.getenv("VERCEL"):
    migrate_and_seed()
