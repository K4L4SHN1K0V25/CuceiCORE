"""
Carga automática de db/seed/sistema-vivo.sql en producción (Vercel), una sola vez:
si ya están sus cuentas no hace nada. El script es una sola transacción con su
propio candado, así que un arranque interrumpido o simultáneo no deja datos a medias.
"""
from pathlib import Path

from sqlalchemy import text

from app.db.session import engine

#: Script del sistema vivo.
SCRIPT = Path(__file__).resolve().parents[2] / "db" / "seed" / "sistema-vivo.sql"
#: Primera cuenta que crea el script: indica que ya se cargó.
MARKER_CODE = "310000001"


def load_if_missing() -> bool:
    """Corre el script si falta; True si lo cargó."""
    # AUTOCOMMIT: el script abre y cierra su propia transacción.
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as connection:
        if connection.scalar(text("SELECT 1 FROM core.users WHERE code = :code"), {"code": MARKER_CODE}):
            return False
        # Cursor directo y sin parámetros: psycopg acepta varias sentencias y no interpreta los % del SQL.
        connection.connection.cursor().execute(SCRIPT.read_text(encoding="utf-8"))
    return True
