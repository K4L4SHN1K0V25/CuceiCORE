"""Artículos 33, 34 y 35 y colegiatura (Fase 11).

  - acad.student_profiles: situaciones nuevas (artículos y bajas).
  - core.notifications: avisos de pago y de situación escolar.
  - core.areas: Comisión de Educación y Comisión de Condonaciones y Becas.
  - adm.request_types: tipos `articulo-33/34/35` (categoría `articulo`) y
    `condonacion`; la antigua `oportunidad` se convierte al artículo que pedía.
  - adm.request_article_details, adm.student_status_events (tablas nuevas).
  - adm.tuition_periods, adm.tuition_orders, adm.tuition_events (tablas nuevas).

En una base con datos (p. ej. Neon) no se crean órdenes de pago: las genera el
administrativo desde "Colegiaturas". En una base vacía el seed llena todo.

Revision ID: d9a3b5c7e1f2
Revises: c4f8a1d2e6b9
Create Date: 2026-11-03 12:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# Identificadores de la revisión (los usa Alembic para ordenar migraciones).
revision: str = "d9a3b5c7e1f2"
down_revision: Union[str, Sequence[str], None] = "c4f8a1d2e6b9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

#: Listas antes y después de esta migración (copia fija: el modelo puede cambiar después).
DOCUMENTS = (
    "copia-acta", "copia-certificado", "copia-dictamen", "constancia-calificaciones", "constancia-horario",
    "constancia-ficha", "constancia-beca", "constancia-estudios", "kardex-certificado",
)
OTHERS = ("recuperacion-nip", "baja-voluntaria", "uniqueid", "credencial", "alta-materia", "baja-materia")
OLD_TYPES = (*DOCUMENTS, "aclaracion-estatus", "oportunidad", *OTHERS)
NEW_TYPES = (*DOCUMENTS, "aclaracion-estatus", "condonacion", "articulo-33", "articulo-34", "articulo-35", *OTHERS)
OLD_CATEGORIES = ("documento", "aclaracion", "credencial", "inscripcion")
NEW_CATEGORIES = ("documento", "aclaracion", "articulo", "credencial", "inscripcion")
OLD_STATUSES = ("Activo", "Baja temporal", "Egresado")
NEW_STATUSES = (*OLD_STATUSES, "Artículo 33", "Artículo 34", "Baja artículo 33", "Baja artículo 35", "Baja administrativa")
OLD_KINDS = ("asignacion", "propuesta", "turno", "invitacion")
NEW_KINDS = (*OLD_KINDS, "pago", "situacion")
AREAS = (
    ("comision-educacion", "Comisión de Educación del Consejo de Centro"),
    ("comision-condonaciones", "Comisión de Condonaciones y Becas"),
)
#: Catálogo nuevo: (tipo, categoría, título, descripción, costo, días, área).
CATALOG = (
    ("condonacion", "aclaracion", "Condonación de colegiatura",
     "Pide que se te perdone el pago de la colegiatura del calendario en curso por tu situación.", 10, 10, "comision-condonaciones"),
    ("articulo-33", "articulo", "Artículo 33 · Repetir materia",
     "Reprobaste en extraordinario: pide repetir la materia en el siguiente ciclo en que se ofrezca.", 0, 5, "coordinacion-inco"),
    ("articulo-34", "articulo", "Artículo 34 · Nueva oportunidad",
     "Te dieron de baja por artículo 33: pide por escrito a la Comisión de Educación una última oportunidad.", 0, 15, "comision-educacion"),
    ("articulo-35", "articulo", "Artículo 35 · Reincorporación excepcional",
     "Tienes baja definitiva: pide al Consejo de Centro que, por excepción, autorice tu reincorporación.", 0, 20, "comision-educacion"),
)


def _in(column: str, values: tuple[str, ...]) -> str:
    """Expresión de un CHECK de lista cerrada."""
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def _replace_check(name: str, table: str, schema: str, condition: str) -> None:
    """Sustituye un CHECK de lista por uno con los valores nuevos."""
    op.drop_constraint(op.f(name), table, schema=schema, type_="check")
    op.create_check_constraint(op.f(name), table, condition, schema=schema)


def upgrade() -> None:
    """Crea las tablas nuevas y convierte las solicitudes de oportunidad que ya existan."""
    _replace_check("ck_student_profiles_status", "student_profiles", "acad", _in("status", NEW_STATUSES))
    _replace_check("ck_notifications_kind", "notifications", "core", _in("kind", NEW_KINDS))
    op.drop_constraint(op.f("ck_request_types_type"), "request_types", schema="adm", type_="check")
    _replace_check("ck_request_types_category", "request_types", "adm", _in("category", NEW_CATEGORIES))

    # --- Detalle de las solicitudes por artículo (debe existir antes de convertir datos)
    op.create_table(
        "request_article_details",
        sa.Column("request_id", sa.String(length=13), nullable=False),
        sa.Column("courses", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("message", sa.String(length=2000), nullable=False),
        sa.Column("dictamen", sa.String(length=40), nullable=True),
        sa.ForeignKeyConstraint(["request_id"], ["adm.requests.id"], name=op.f("fk_request_article_details_request_id"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("request_id", name=op.f("pk_request_article_details")),
        schema="adm",
    )

    conn = op.get_bind()
    if conn.scalar(sa.text("SELECT count(*) FROM adm.request_types")):
        for code, name in AREAS:
            conn.execute(sa.text("INSERT INTO core.areas (code, name, kind) VALUES (:code, :name, 'coordinacion') ON CONFLICT (code) DO NOTHING"), {"code": code, "name": name})
        for type_, category, title, description, cost, days, area in CATALOG:
            conn.execute(sa.text("""
                INSERT INTO adm.request_types (type, category, title, description, cost, processing_days, area_id)
                VALUES (:type, :category, :title, :description, :cost, :days, (SELECT id FROM core.areas WHERE code = :area))
            """), {"type": type_, "category": category, "title": title, "description": description, "cost": cost, "days": days, "area": area})
        # La vieja "oportunidad" solo guardaba un mensaje: pasa al artículo que pedía, sin materias.
        conn.execute(sa.text("""
            INSERT INTO adm.request_article_details (request_id, courses, message)
            SELECT i.request_id, '[]'::jsonb, i.message FROM adm.request_inquiry_details i
            JOIN adm.requests r ON r.id = i.request_id WHERE r.type = 'oportunidad'
        """))
        conn.execute(sa.text("""
            UPDATE adm.requests r SET type = i.option FROM adm.request_inquiry_details i
            WHERE i.request_id = r.id AND r.type = 'oportunidad'
        """))
        conn.execute(sa.text("""
            DELETE FROM adm.request_inquiry_details i USING adm.requests r
            WHERE r.id = i.request_id AND r.type IN ('articulo-33', 'articulo-34')
        """))
        conn.execute(sa.text("DELETE FROM adm.request_types WHERE type = 'oportunidad'"))
    op.create_check_constraint(op.f("ck_request_types_type"), "request_types", _in("type", NEW_TYPES), schema="adm")

    # --- Historial de la situación escolar
    op.create_table(
        "student_status_events",
        sa.Column("id", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("student_code", sa.CHAR(length=9), nullable=False),
        sa.Column("previous_status", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("by_code", sa.CHAR(length=9), nullable=False),
        sa.Column("by_label", sa.String(length=120), nullable=False),
        sa.Column("note", sa.String(length=500), nullable=False),
        sa.Column("request_id", sa.String(length=13), nullable=True),
        sa.ForeignKeyConstraint(["by_code"], ["core.users.code"], name=op.f("fk_student_status_events_by_code")),
        sa.ForeignKeyConstraint(["request_id"], ["adm.requests.id"], name=op.f("fk_student_status_events_request_id"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["student_code"], ["core.users.code"], name=op.f("fk_student_status_events_student_code")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_student_status_events")),
        schema="adm",
    )
    op.create_index("ix_student_status_events_student_code", "student_status_events", ["student_code", "at"], schema="adm")

    # --- Colegiatura
    op.create_table(
        "tuition_periods",
        sa.Column("calendar", sa.CHAR(length=5), nullable=False),
        sa.Column("tuition_amount", sa.Numeric(precision=8, scale=2), nullable=False),
        sa.Column("hologram_amount", sa.Numeric(precision=8, scale=2), nullable=False),
        sa.Column("due_on", sa.Date(), nullable=False),
        sa.CheckConstraint("tuition_amount >= 0 AND hologram_amount >= 0", name=op.f("ck_tuition_periods_amounts")),
        sa.ForeignKeyConstraint(["calendar"], ["acad.calendars.code"], name=op.f("fk_tuition_periods_calendar")),
        sa.PrimaryKeyConstraint("calendar", name=op.f("pk_tuition_periods")),
        schema="adm",
    )
    op.create_table(
        "tuition_orders",
        sa.Column("id", sa.String(length=13), nullable=False),
        sa.Column("student_code", sa.CHAR(length=9), nullable=False),
        sa.Column("calendar", sa.CHAR(length=5), nullable=False),
        sa.Column("tuition_amount", sa.Numeric(precision=8, scale=2), nullable=False),
        sa.Column("hologram_amount", sa.Numeric(precision=8, scale=2), nullable=False),
        sa.Column("due_on", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=13), server_default=sa.text("'pendiente'"), nullable=False),
        sa.Column("method", sa.String(length=13), nullable=True),
        sa.Column("paid_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("id ~ '^OP-[0-9]{4}-[0-9]{5}$'", name=op.f("ck_tuition_orders_id")),
        sa.CheckConstraint(_in("status", ("pendiente", "por-conciliar", "pagada", "condonada")), name=op.f("ck_tuition_orders_status")),
        sa.CheckConstraint("method IS NULL OR " + _in("method", ("tarjeta", "transferencia", "banco", "ventanilla")), name=op.f("ck_tuition_orders_method")),
        sa.ForeignKeyConstraint(["calendar"], ["acad.calendars.code"], name=op.f("fk_tuition_orders_calendar")),
        sa.ForeignKeyConstraint(["student_code"], ["core.users.code"], name=op.f("fk_tuition_orders_student_code")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tuition_orders")),
        sa.UniqueConstraint("student_code", "calendar", name=op.f("uq_tuition_orders_student_code")),
        schema="adm",
    )
    op.create_index("ix_tuition_orders_calendar", "tuition_orders", ["calendar", "status"], schema="adm")
    op.create_table(
        "tuition_events",
        sa.Column("id", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("order_id", sa.String(length=13), nullable=False),
        sa.Column("title", sa.String(length=80), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("by_label", sa.String(length=120), nullable=False),
        sa.Column("note", sa.String(length=500), nullable=True),
        sa.ForeignKeyConstraint(["order_id"], ["adm.tuition_orders.id"], name=op.f("fk_tuition_events_order_id"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_tuition_events")),
        schema="adm",
    )
    op.create_index("ix_tuition_events_order_id", "tuition_events", ["order_id", "at"], schema="adm")


def downgrade() -> None:
    """
    Regresa al esquema anterior: las órdenes de pago y el historial se BORRAN, las
    solicitudes por artículo vuelven a `oportunidad` (la 35 se borra: no existía),
    las condonaciones se BORRAN y los alumnos en artículo o baja regresan a "Activo".
    """
    conn = op.get_bind()
    op.drop_table("tuition_events", schema="adm")
    op.drop_table("tuition_orders", schema="adm")
    op.drop_table("tuition_periods", schema="adm")
    op.drop_table("student_status_events", schema="adm")

    conn.execute(sa.text("UPDATE acad.student_profiles SET status = 'Activo' WHERE NOT (" + _in("status", OLD_STATUSES) + ")"))
    conn.execute(sa.text("DELETE FROM core.notifications WHERE kind IN ('pago', 'situacion')"))
    _replace_check("ck_notifications_kind", "notifications", "core", _in("kind", OLD_KINDS))
    _replace_check("ck_student_profiles_status", "student_profiles", "acad", _in("status", OLD_STATUSES))

    op.drop_constraint(op.f("ck_request_types_type"), "request_types", schema="adm", type_="check")
    if conn.scalar(sa.text("SELECT count(*) FROM adm.request_types")):
        conn.execute(sa.text("DELETE FROM adm.requests WHERE type IN ('articulo-35', 'condonacion')"))
        conn.execute(sa.text("""
            INSERT INTO adm.request_types (type, category, title, description, cost, processing_days, area_id)
            VALUES ('oportunidad', 'aclaracion', 'Solicitud de oportunidad',
                    'Pide una oportunidad para continuar tus estudios por artículo 33 o 34 del Reglamento.', 0, 5,
                    (SELECT id FROM core.areas WHERE code = 'coordinacion-inco'))
        """))
        conn.execute(sa.text("""
            INSERT INTO adm.request_inquiry_details (request_id, option, message)
            SELECT a.request_id, r.type, left(a.message, 1000) FROM adm.request_article_details a
            JOIN adm.requests r ON r.id = a.request_id
        """))
        conn.execute(sa.text("UPDATE adm.requests SET type = 'oportunidad' WHERE type IN ('articulo-33', 'articulo-34')"))
        conn.execute(sa.text("DELETE FROM adm.request_types WHERE type IN ('condonacion', 'articulo-33', 'articulo-34', 'articulo-35')"))
        conn.execute(sa.text("DELETE FROM core.areas WHERE code IN ('comision-educacion', 'comision-condonaciones')"))
    op.drop_table("request_article_details", schema="adm")
    _replace_check("ck_request_types_category", "request_types", "adm", _in("category", OLD_CATEGORIES))
    op.create_check_constraint(op.f("ck_request_types_type"), "request_types", _in("type", OLD_TYPES), schema="adm")
