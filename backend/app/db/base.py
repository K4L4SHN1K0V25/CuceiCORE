"""
Clase base de los modelos ORM (SQLAlchemy 2.x).

Todos los modelos de CuceiCORE heredan de `Base`. Su `metadata` es la que
Alembic compara contra la base real para autogenerar migraciones
(`migrations/env.py`).

Diseño de referencia: `docs/PropuestaBASEDATOS.md`.
"""
from sqlalchemy import MetaData
from sqlalchemy.orm import DeclarativeBase

# Esquemas de PostgreSQL, uno por módulo (docs/PropuestaBASEDATOS.md §1).
# Los modelos los usan en `__table_args__ = {"schema": SCHEMA_CORE}`.
SCHEMA_CORE = "core"  # personas, roles, acceso y folios
SCHEMA_ACAD = "acad"  # plan de estudios, calendarios, grupos y kardex
SCHEMA_LMS = "lms"  # aula virtual: actividades, entregas, avisos y archivos
SCHEMA_ADM = "adm"  # gestión administrativa: trámites y problemáticas

#: Lista de esquemas propios; Alembic solo revisa los objetos de estos esquemas.
APP_SCHEMAS = (SCHEMA_CORE, SCHEMA_ACAD, SCHEMA_LMS, SCHEMA_ADM)

# Convención de nombres de restricciones e índices. Debe coincidir con el DDL
# del documento de diseño (pk_, fk_, uq_, ck_, ix_ + tabla + columna) para
# que las migraciones generen nombres estables y se puedan borrar o renombrar
# sin adivinar el nombre que PostgreSQL habría inventado.
NAMING_CONVENTION = {
    "pk": "pk_%(table_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "ix": "ix_%(table_name)s_%(column_0_name)s",
}


class Base(DeclarativeBase):
    """Base declarativa compartida por todos los modelos."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)


def check_in(column: str, values: tuple[str, ...]) -> str:
    """
    Arma la expresión de un CHECK de lista cerrada, p. ej.
    `check_in("role", ROLES)` → `role IN ('alumno', 'profesor', 'admin')`.

    Las listas viven como tuplas en cada módulo de modelos para que el
    backend (validaciones de Pydantic) y la base usen exactamente los mismos
    valores, que a su vez son los de los tipos del frontend.
    """
    quoted = ", ".join(f"'{value}'" for value in values)
    return f"{column} IN ({quoted})"
