"""Oferta académica y registro de materias (Fase 10).

  - acad.class_groups: respuesta del profesor (`assignment_status`) y fecha en
    que creó el tablón (`lms_opened_at`).
  - acad.enrollments: fecha en que el alumno aceptó la invitación al aula
    (`lms_joined_at`).
  - acad.group_proposals: horario alterno que propone el profesor.
  - acad.registration_windows + acad.window_releases: periodos de registro y
    lugares que libera cada uno.
  - acad.registration_turns: turno de cada alumno (promedio o rifa).
  - core.notifications: avisos de cada persona.

Los grupos e inscripciones que ya existan (p. ej. en Neon) quedan como antes
de la fase: aceptados, con el aula abierta y los alumnos ya unidos.

Revision ID: c4f8a1d2e6b9
Revises: b7d2e4a91c3f
Create Date: 2026-10-30 12:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# Identificadores de la revisión (los usa Alembic para ordenar migraciones).
revision: str = "c4f8a1d2e6b9"
down_revision: Union[str, Sequence[str], None] = "b7d2e4a91c3f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _in(column: str, values: tuple[str, ...]) -> str:
    """Expresión de un CHECK de lista cerrada."""
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def upgrade() -> None:
    """Crea las columnas y tablas nuevas y deja los datos existentes como estaban."""
    # --- Grupos: respuesta del profesor y tablón
    op.add_column("class_groups", sa.Column("assignment_status", sa.String(length=10), server_default=sa.text("'pendiente'"), nullable=False), schema="acad")
    op.add_column("class_groups", sa.Column("lms_opened_at", sa.DateTime(timezone=True), nullable=True), schema="acad")
    op.create_check_constraint(
        op.f("ck_class_groups_assignment"), "class_groups", _in("assignment_status", ("pendiente", "aceptada", "propuesta")), schema="acad",
    )
    # --- Inscripciones: invitación al aula aceptada
    op.add_column("enrollments", sa.Column("lms_joined_at", sa.DateTime(timezone=True), nullable=True), schema="acad")

    # Datos anteriores: el grupo ya funcionaba como aula y sus alumnos ya la veían.
    op.execute("UPDATE acad.class_groups SET assignment_status = 'aceptada', lms_opened_at = created_at")
    op.execute("UPDATE acad.enrollments SET lms_joined_at = enrolled_at")

    # --- Propuestas de horario del profesor
    op.create_table(
        "group_proposals",
        sa.Column("id", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("nrc", sa.CHAR(length=6), nullable=False),
        sa.Column("professor_code", sa.CHAR(length=9), nullable=False),
        sa.Column("sessions", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("note", sa.String(length=500), server_default=sa.text("''"), nullable=False),
        sa.Column("status", sa.String(length=10), server_default=sa.text("'pendiente'"), nullable=False),
        sa.Column("response", sa.String(length=500), server_default=sa.text("''"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resolved_by", sa.CHAR(length=9), nullable=True),
        sa.CheckConstraint(_in("status", ("pendiente", "aceptada", "rechazada")), name=op.f("ck_group_proposals_status")),
        sa.ForeignKeyConstraint(["nrc"], ["acad.class_groups.nrc"], name=op.f("fk_group_proposals_nrc"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["professor_code"], ["core.users.code"], name=op.f("fk_group_proposals_professor_code")),
        sa.ForeignKeyConstraint(["resolved_by"], ["core.users.code"], name=op.f("fk_group_proposals_resolved_by")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_group_proposals")),
        schema="acad",
    )
    # Una sola propuesta pendiente por grupo.
    op.create_index("uq_group_proposals_pending", "group_proposals", ["nrc"], unique=True, schema="acad",
                    postgresql_where=sa.text("status = 'pendiente'"))

    # --- Periodos de registro y lugares que libera cada uno
    op.create_table(
        "registration_windows",
        sa.Column("id", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("calendar", sa.CHAR(length=5), nullable=False),
        sa.Column("label", sa.String(length=80), nullable=False),
        sa.Column("opens_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closes_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by", sa.CHAR(length=9), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("opens_at < closes_at", name=op.f("ck_registration_windows_dates")),
        sa.ForeignKeyConstraint(["calendar"], ["acad.calendars.code"], name=op.f("fk_registration_windows_calendar")),
        sa.ForeignKeyConstraint(["created_by"], ["core.users.code"], name=op.f("fk_registration_windows_created_by")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_registration_windows")),
        schema="acad",
    )
    op.create_index("ix_registration_windows_calendar", "registration_windows", ["calendar", "opens_at"], schema="acad")
    op.create_table(
        "window_releases",
        sa.Column("window_id", sa.Integer(), nullable=False),
        sa.Column("nrc", sa.CHAR(length=6), nullable=False),
        sa.Column("seats", sa.SmallInteger(), nullable=False),
        sa.CheckConstraint("seats BETWEEN 1 AND 200", name=op.f("ck_window_releases_seats")),
        sa.ForeignKeyConstraint(["window_id"], ["acad.registration_windows.id"], name=op.f("fk_window_releases_window_id"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["nrc"], ["acad.class_groups.nrc"], name=op.f("fk_window_releases_nrc"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("window_id", "nrc", name=op.f("pk_window_releases")),
        schema="acad",
    )

    # --- Turnos de registro
    op.create_table(
        "registration_turns",
        sa.Column("calendar", sa.CHAR(length=5), nullable=False),
        sa.Column("student_code", sa.CHAR(length=9), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("average", sa.Numeric(precision=5, scale=2), nullable=True),
        sa.Column("raffle", sa.Integer(), nullable=True),
        sa.Column("opens_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["calendar"], ["acad.calendars.code"], name=op.f("fk_registration_turns_calendar")),
        sa.ForeignKeyConstraint(["student_code"], ["core.users.code"], name=op.f("fk_registration_turns_student_code")),
        sa.PrimaryKeyConstraint("calendar", "student_code", name=op.f("pk_registration_turns")),
        schema="acad",
    )
    op.create_index("ix_registration_turns_position", "registration_turns", ["calendar", "position"], schema="acad")

    # --- Avisos
    op.create_table(
        "notifications",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("user_code", sa.CHAR(length=9), nullable=False),
        sa.Column("kind", sa.String(length=12), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("body", sa.String(length=300), nullable=False),
        sa.Column("href", sa.String(length=200), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(_in("kind", ("asignacion", "propuesta", "turno", "invitacion")), name=op.f("ck_notifications_kind")),
        sa.ForeignKeyConstraint(["user_code"], ["core.users.code"], name=op.f("fk_notifications_user_code"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notifications")),
        schema="core",
    )
    op.create_index("ix_notifications_user_code", "notifications", ["user_code", "created_at"], schema="core")


def downgrade() -> None:
    """Quita las tablas y columnas de la fase (los periodos, turnos, propuestas y avisos se pierden)."""
    op.drop_index("ix_notifications_user_code", table_name="notifications", schema="core")
    op.drop_table("notifications", schema="core")
    op.drop_index("ix_registration_turns_position", table_name="registration_turns", schema="acad")
    op.drop_table("registration_turns", schema="acad")
    op.drop_table("window_releases", schema="acad")
    op.drop_index("ix_registration_windows_calendar", table_name="registration_windows", schema="acad")
    op.drop_table("registration_windows", schema="acad")
    op.drop_index("uq_group_proposals_pending", table_name="group_proposals", schema="acad")
    op.drop_table("group_proposals", schema="acad")
    op.drop_column("enrollments", "lms_joined_at", schema="acad")
    op.drop_constraint(op.f("ck_class_groups_assignment"), "class_groups", schema="acad", type_="check")
    op.drop_column("class_groups", "lms_opened_at", schema="acad")
    op.drop_column("class_groups", "assignment_status", schema="acad")
