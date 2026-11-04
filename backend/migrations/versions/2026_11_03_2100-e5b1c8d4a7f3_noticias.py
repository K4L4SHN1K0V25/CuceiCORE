"""Noticias públicas del login en la base (core.news).

Antes eran texto fijo en el frontend. En una base con datos (p. ej. Neon) se
cargan las mismas seis noticias; en una base vacía las carga el seed.

Revision ID: e5b1c8d4a7f3
Revises: d9a3b5c7e1f2
Create Date: 2026-11-03 21:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# Identificadores de la revisión (los usa Alembic para ordenar migraciones).
revision: str = "e5b1c8d4a7f3"
down_revision: Union[str, Sequence[str], None] = "d9a3b5c7e1f2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

PORTAL = "https://www.udg.mx/es/noticias"
#: Noticias que estaban en el frontend: (sección, título, resumen, enlace).
NEWS = (
    ("Becas", "Convocatorias de becas y apoyos para estudiantes", "Consulta las becas vigentes, sus requisitos y fechas de registro en el portal de la universidad.", PORTAL),
    ("Investigación", "Proyectos de investigación en CUCEI", "Estudiantes y académicos del centro desarrollan proyectos de ciencia e ingeniería.", "https://www.cucei.udg.mx"),
    ("Vinculación", "Prácticas profesionales y bolsa de trabajo", "Opciones de prácticas, servicio social y vacantes para estudiantes y egresados.", PORTAL),
    ("Internacional", "Movilidad e intercambio académico", "Programas para estudiar un periodo en otra universidad del país o del extranjero.", PORTAL),
    ("Deporte y cultura", "Actividades deportivas y culturales", "Torneos, talleres y eventos abiertos a la comunidad universitaria.", PORTAL),
    ("Servicios", "Bibliotecas y recursos digitales", "Acceso a bases de datos, libros electrónicos y espacios de estudio.", PORTAL),
)


def upgrade() -> None:
    """Crea la tabla y, si la base ya tiene datos, carga las noticias."""
    op.create_table(
        "news",
        sa.Column("id", sa.Integer(), sa.Identity(always=False), nullable=False),
        sa.Column("section", sa.String(length=40), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("summary", sa.String(length=300), nullable=False),
        sa.Column("href", sa.String(length=300), nullable=False),
        sa.Column("is_published", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("href ~ '^https?://'", name=op.f("ck_news_href")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_news")),
        schema="core",
    )
    conn = op.get_bind()
    if conn.scalar(sa.text("SELECT count(*) FROM core.users")):
        for section, title, summary, href in NEWS:
            conn.execute(
                sa.text("INSERT INTO core.news (section, title, summary, href) VALUES (:section, :title, :summary, :href)"),
                {"section": section, "title": title, "summary": summary, "href": href},
            )


def downgrade() -> None:
    """Borra la tabla y sus noticias."""
    op.drop_table("news", schema="core")
