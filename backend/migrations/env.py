"""
Entorno de ejecución de Alembic (migraciones de la base de datos).

Alembic ejecuta este archivo en cada comando (`upgrade`, `downgrade`,
`revision --autogenerate`). Aquí se define:
  - De dónde sale la cadena de conexión (`DATABASE_URL`, no el .ini).
  - Qué metadata comparar al autogenerar (la de `app.db.base.Base`).
  - Que solo se consideren los esquemas propios (core, acad, lms, adm).
"""
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

# Importar los modelos registra sus tablas en Base.metadata.
import app.models  # noqa: F401
from app.db.base import APP_SCHEMAS, Base
from app.db.session import get_database_url

# Objeto de configuración de Alembic (valores de alembic.ini).
config = context.config

# La URL se inyecta desde el entorno para no guardar credenciales en el .ini.
# Se escapan los "%" porque configparser los interpreta como interpolación.
config.set_main_option("sqlalchemy.url", get_database_url().replace("%", "%%"))

# Configura el logging según las secciones [loggers] de alembic.ini.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

#: Metadata con todas las tablas de los modelos; base del autogenerate.
target_metadata = Base.metadata


def include_name(name, type_, parent_names):
    """
    Filtra los objetos que Alembic revisa al autogenerar: solo los esquemas
    propios. Así no intenta borrar tablas de sistema ni de otros esquemas.
    """
    if type_ == "schema":
        return name in APP_SCHEMAS
    return True


def _configure_kwargs() -> dict:
    """Opciones comunes de los modos offline y online."""
    return {
        "target_metadata": target_metadata,
        "include_schemas": True,  # el modelo usa varios esquemas
        "include_name": include_name,
        "compare_type": True,  # detecta cambios de tipo (p. ej. VARCHAR(120) → (200))
        "compare_server_default": True,  # detecta cambios de DEFAULT
        # La tabla alembic_version va siempre en `public`, sin depender del
        # search_path del rol (y fuera de los esquemas de la aplicación).
        "version_table_schema": "public",
    }


def run_migrations_offline() -> None:
    """
    Modo offline: genera el SQL sin conectarse (`alembic upgrade head --sql`).
    Útil para entregar el script a un DBA o revisarlo antes de aplicarlo.
    """
    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        **_configure_kwargs(),
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Modo online: se conecta a PostgreSQL y aplica las migraciones."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,  # una conexión por comando; no hace falta pool
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, **_configure_kwargs())
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
