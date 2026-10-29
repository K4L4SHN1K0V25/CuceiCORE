"""
Conexión a PostgreSQL: motor (engine) y fábrica de sesiones del ORM.

Variables de entorno (ver `backend/.env.example`):

    DATABASE_URL     Cadena de conexión con el driver psycopg 3:
                       - desde el host:          postgresql+psycopg://cuceicore:...@localhost:5432/cuceicore
                       - dentro de docker compose: postgresql+psycopg://cuceicore:...@db:5432/cuceicore
    DB_POOL          "queue" (por defecto) = pool de conexiones propio del proceso.
                     "null" = sin pool: abre y cierra una conexión por uso. Es lo
                     indicado en serverless (Vercel), donde cada instancia de la
                     función tendría su propio pool y agotaría las conexiones de
                     la base. En ese caso, apuntar DATABASE_URL al *pooler* del
                     proveedor (Neon: host "-pooler"; Supabase: puerto 6543,
                     modo transacción), que reparte pocas conexiones reales.
    DB_POOL_SIZE     Conexiones fijas del pool "queue" (por defecto 5).
    DB_MAX_OVERFLOW  Conexiones extra temporales del pool "queue" (por defecto 5).
"""
import os
import re

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import NullPool

# Lee `backend/.env` si existe (en Docker las variables ya vienen del entorno).
load_dotenv()


def get_database_url() -> str:
    """Devuelve `DATABASE_URL` o falla con un mensaje claro si no está definida."""
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("Falta la variable DATABASE_URL (copia backend/.env.example a backend/.env).")
    # Neon/Vercel entregan "postgres://" o "postgresql://"; SQLAlchemy necesita el driver psycopg 3.
    return re.sub(r"^postgres(ql)?://", "postgresql+psycopg://", url)


def build_engine() -> Engine:
    """
    Crea el motor según `DB_POOL`.
      - pool_pre_ping: descarta conexiones caídas antes de usarlas (solo aplica
        con pool; con NullPool cada conexión es nueva).
    """
    url = get_database_url()
    # En Vercel (VERCEL=1) el valor por defecto es "null": cada instancia es efímera.
    if os.getenv("DB_POOL", "null" if os.getenv("VERCEL") else "queue").lower() == "null":
        # Serverless: sin pool propio; el pooler del proveedor reutiliza conexiones.
        return create_engine(url, poolclass=NullPool)
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_size=int(os.getenv("DB_POOL_SIZE", "5")),
        max_overflow=int(os.getenv("DB_MAX_OVERFLOW", "5")),
    )


#: Motor compartido por la aplicación.
engine = build_engine()

#: Fábrica de sesiones. `expire_on_commit=False` permite seguir leyendo los
#: objetos después del commit (útil al devolverlos en la respuesta de la API).
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
