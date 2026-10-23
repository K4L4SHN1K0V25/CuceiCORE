"""
Almacenamiento del contenido de los archivos (la base solo guarda metadatos
en `lms.files`, con la clave `storage_key`).

  - 'plantillas/<nombre>' → carpeta de plantillas institucionales (solo lectura).
  - cualquier otra clave  → carpeta de archivos subidos (FILES_DIR).

shortcut: disco local; en serverless (Vercel) no hay disco persistente, así
que al desplegar ahí hay que cambiar estas tres funciones por un
almacenamiento de objetos (Vercel Blob, S3, Azure Blob) con las mismas claves.
Las claves las genera siempre la API (con UUID), nunca el usuario.
"""
from pathlib import Path

from app.core.config import get_settings

_TEMPLATES_PREFIX = "plantillas/"


def _path(key: str) -> Path:
    """Ruta en disco de una clave de almacenamiento."""
    settings = get_settings()
    if key.startswith(_TEMPLATES_PREFIX):
        return settings.templates_dir / key.removeprefix(_TEMPLATES_PREFIX)
    return settings.files_dir / key


def save(key: str, data: bytes) -> None:
    """Guarda el contenido bajo la clave (crea las carpetas necesarias)."""
    path = _path(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def read(key: str) -> bytes | None:
    """Contenido de la clave, o None si no existe (p. ej. entregas sembradas solo con metadatos)."""
    path = _path(key)
    return path.read_bytes() if path.is_file() else None


def delete(key: str) -> None:
    """Borra el contenido de la clave si existe (nunca las plantillas)."""
    if not key.startswith(_TEMPLATES_PREFIX):
        _path(key).unlink(missing_ok=True)
