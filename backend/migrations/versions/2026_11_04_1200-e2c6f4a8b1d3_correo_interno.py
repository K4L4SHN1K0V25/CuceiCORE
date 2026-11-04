"""Correo interno simulado.

  - core.mails: remitente (NULL = sistema), destinatario, asunto, cuerpo y rutas
    de los adjuntos; un envío de 1 a N personas deja una fila por destinatario.

Los avisos que ya existan se copian como correos del sistema, con su estado de
lectura, para que la bandeja no empiece vacía en una base con datos.

Revision ID: e2c6f4a8b1d3
Revises: e5b1c8d4a7f3
Create Date: 2026-11-04 12:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# Identificadores de la revisión (los usa Alembic para ordenar migraciones).
revision: str = "e2c6f4a8b1d3"
down_revision: Union[str, Sequence[str], None] = "e5b1c8d4a7f3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Crea la tabla y copia los avisos existentes."""
    op.create_table(
        "mails",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=False), nullable=False),
        sa.Column("sender_code", sa.CHAR(length=9), nullable=True),
        sa.Column("recipient_code", sa.CHAR(length=9), nullable=False),
        sa.Column("subject", sa.String(length=120), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("file_paths", sa.ARRAY(sa.String(length=300)), server_default=sa.text("'{}'"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["sender_code"], ["core.users.code"], name=op.f("fk_mails_sender_code"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recipient_code"], ["core.users.code"], name=op.f("fk_mails_recipient_code"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_mails")),
        schema="core",
    )
    op.create_index("ix_mails_recipient_code", "mails", ["recipient_code", "created_at"], schema="core")
    op.create_index("ix_mails_sender_code", "mails", ["sender_code", "created_at"], schema="core")
    op.execute(
        "INSERT INTO core.mails (recipient_code, subject, body, created_at, read_at) "
        "SELECT user_code, title, body, created_at, read_at FROM core.notifications"
    )


def downgrade() -> None:
    """Quita la tabla (los correos se pierden; los archivos quedan en disco)."""
    op.drop_index("ix_mails_sender_code", table_name="mails", schema="core")
    op.drop_index("ix_mails_recipient_code", table_name="mails", schema="core")
    op.drop_table("mails", schema="core")
