"""
Configuración de la API, leída de variables de entorno (y de `backend/.env`
en desarrollo). La conexión a la base (`DATABASE_URL`, `DB_POOL`...) la lee
`app/db/session.py`; aquí solo va lo propio de la API.

Variables (ver `backend/.env.example`):

    APP_ENV         "development" (por defecto) o "production".
    SESSION_SECRET  Clave HS256 del token de sesión. DEBE ser la misma que usa
                    el frontend (Next.js verifica el token en su proxy sin
                    llamar a la API; docs/PropuestaBACKEND.md §4.2).
    FILES_DIR       Carpeta donde se guardan los archivos subidos (material,
                    entregas y documentos emitidos). En Docker es un volumen.
    TEMPLATES_DIR   Carpeta con el contenido de las plantillas institucionales
                    (storage_key 'plantillas/<nombre>').
"""
import os
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Misma clave de respaldo que `frontend/src/lib/auth/session-token.ts`: así
# `npm run dev` y `uvicorn` sin .env firman y verifican con la misma clave.
DEV_FALLBACK_SECRET = "cuceicore-dev-secret-no-usar-en-produccion"

#: Carpeta `backend/` (base de las rutas por defecto en desarrollo local).
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Valores de configuración; cada campo se llena con la variable homónima."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # En Vercel (VERCEL=1) se asume producción y solo /tmp admite escritura
    # (shortcut: /tmp es efímero, los archivos subidos se pierden; usar Vercel Blob para uso real).
    app_env: str = "production" if os.getenv("VERCEL") else "development"
    session_secret: str = ""
    files_dir: Path = Path("/tmp/cuceicore-files") if os.getenv("VERCEL") else BACKEND_DIR / "data" / "files"
    templates_dir: Path = BACKEND_DIR / "db" / "seed" / "plantillas"

    @property
    def is_production(self) -> bool:
        """Verdadero si la API corre en producción."""
        return self.app_env.lower() == "production"

    @property
    def jwt_secret(self) -> str:
        """
        Clave de firma del token. En producción es obligatoria; en desarrollo
        se usa la de respaldo (igual que el frontend).
        """
        if self.session_secret:
            return self.session_secret
        if self.is_production:
            raise RuntimeError("Falta la variable de entorno SESSION_SECRET.")
        return DEV_FALLBACK_SECRET


@lru_cache
def get_settings() -> Settings:
    """Configuración única del proceso (se lee una sola vez)."""
    return Settings()
