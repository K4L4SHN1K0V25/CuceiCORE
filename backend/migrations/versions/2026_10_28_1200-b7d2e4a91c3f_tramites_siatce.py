"""Trámites al estilo SIATCE: documentos, aclaraciones, credencial, contacto y tutor.

  - core.users: correo alterno y teléfonos (perfil del usuario).
  - lms.files: kind 'credencial' (foto, firma e identificación del alumno).
  - adm.cases: canal 'alumno' (mensajes al tutor desde el portal).
  - adm.request_types: columna `category` y el catálogo nuevo; la constancia
    genérica se divide en un tipo por documento (cada uno con su costo y plazo).
  - adm.request_document_details: sin `constancia_kind` (el tipo ya lo dice).
  - adm.request_inquiry_details y adm.request_credential_details (tablas nuevas).

Si la base ya tiene datos (p. ej. Neon), las solicitudes de constancia pasan
al tipo nuevo según su variante. En una base vacía el seed llena el catálogo.

Revision ID: b7d2e4a91c3f
Revises: 95c44a1ed0f9
Create Date: 2026-10-28 12:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# Identificadores de la revisión (los usa Alembic para ordenar migraciones).
revision: str = "b7d2e4a91c3f"
down_revision: Union[str, Sequence[str], None] = "95c44a1ed0f9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

#: Tipos de trámite antes y después de esta migración (copia fija: el modelo puede cambiar después).
OLD_TYPES = ("constancia", "kardex-certificado", "alta-materia", "baja-materia")
NEW_TYPES = (
    "copia-acta", "copia-certificado", "copia-dictamen", "constancia-calificaciones", "constancia-horario",
    "constancia-ficha", "constancia-beca", "constancia-estudios", "kardex-certificado",
    "aclaracion-estatus", "oportunidad", "recuperacion-nip", "baja-voluntaria", "uniqueid",
    "credencial", "alta-materia", "baja-materia",
)
CATEGORIES = ("documento", "aclaracion", "credencial", "inscripcion")
#: Variante de la constancia genérica → tipo nuevo.
CONSTANCIA_TO_TYPE = {
    "estudios": "constancia-estudios",
    "calificaciones": "constancia-calificaciones",
    "horario": "constancia-horario",
}

#: Catálogo nuevo: (tipo, categoría, título, descripción, costo, días hábiles, área).
#: Costos y plazos de SIATCE CUCEI; alta y baja conservan los suyos.
CATALOG = (
    ("copia-acta", "documento", "Copia certificada de acta de nacimiento",
     "Si tu acta de nacimiento está en el archivo de Control Escolar, se te entrega una copia certificada.", 91, 3, "control-escolar"),
    ("copia-certificado", "documento", "Copia certificada del certificado de preparatoria",
     "Si tu certificado de preparatoria está en el archivo de Control Escolar, se te entrega una copia certificada.", 91, 3, "control-escolar"),
    ("copia-dictamen", "documento", "Copia del dictamen de acreditación",
     "Copia del dictamen que emitió la Comisión de Acreditación y Revalidación de Estudios, si ya hiciste ese trámite.", 91, 3, "control-escolar"),
    ("constancia-calificaciones", "documento", "Constancia con calificaciones",
     "Materias cursadas y aprobadas, créditos obtenidos, ciclo en que se cursaron y promedio a la fecha.", 63, 3, "control-escolar"),
    ("constancia-horario", "documento", "Constancia con horario",
     "Materias, horarios y periodo del ciclo escolar en curso.", 39, 1, "control-escolar"),
    ("constancia-ficha", "documento", "Constancia de ficha técnica",
     "Promedio general, promedio por ciclo escolar y total de créditos obtenidos a la fecha.", 39, 1, "control-escolar"),
    ("constancia-beca", "documento", "Constancia para beca",
     "Hace constar que eres alumno de licenciatura con tu promedio, el del semestre anterior y tus créditos.", 39, 1, "control-escolar"),
    ("constancia-estudios", "documento", "Constancia sin calificaciones",
     "Hace constar que eres alumno de la licenciatura, con el inicio y término del calendario vigente.", 39, 1, "control-escolar"),
    ("kardex-certificado", "documento", "Kardex certificado",
     "Materias cursadas con calificación, créditos, ciclo y promedio, certificado por el Coordinador de Control Escolar.", 39, 1, "control-escolar"),
    ("aclaracion-estatus", "aclaracion", "Aclaración de estatus",
     "Aclara tu situación escolar: artículo 34, baja por artículo 33, baja administrativa o egreso.", 0, 5, "control-escolar"),
    ("oportunidad", "aclaracion", "Solicitud de oportunidad",
     "Pide una oportunidad para continuar tus estudios por artículo 33 o 34 del Reglamento.", 0, 5, "coordinacion-inco"),
    ("recuperacion-nip", "aclaracion", "Recuperación de NIP de SIIAU",
     "Restablece el NIP con el que entras a SIIAU.", 0, 2, "control-escolar"),
    ("baja-voluntaria", "aclaracion", "Baja voluntaria",
     "Baja temporal o definitiva de la carrera, con retiro de documentos.", 0, 5, "control-escolar"),
    ("uniqueid", "aclaracion", "Solicitud de UNIQUEID",
     "Alta o reposición de tu UNIQUEID, la cuenta institucional de servicios en línea.", 0, 2, "control-escolar"),
    ("credencial", "credencial", "Credencial de alumno",
     "Sube tu foto, firma e identificación para tramitar tu credencial.", 0, 10, "control-escolar"),
)


def _in(column: str, values: tuple[str, ...]) -> str:
    """Expresión de un CHECK de lista cerrada."""
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def upgrade() -> None:
    """Aplica el esquema nuevo y convierte los datos que ya existan."""
    # --- Contacto de la persona
    op.add_column("users", sa.Column("alt_email", sa.String(length=254), nullable=True), schema="core")
    op.add_column("users", sa.Column("home_phone", sa.String(length=15), nullable=True), schema="core")
    op.add_column("users", sa.Column("mobile_phone", sa.String(length=15), nullable=True), schema="core")

    # --- Archivos de credencial: pertenecen al alumno, sin grupo (como un documento)
    op.drop_constraint(op.f("ck_files_kind"), "files", schema="lms", type_="check")
    op.drop_constraint(op.f("ck_files_scope"), "files", schema="lms", type_="check")
    op.create_check_constraint(op.f("ck_files_kind"), "files", _in("kind", ("plantilla", "material", "entrega", "documento", "credencial")), schema="lms")
    op.create_check_constraint(
        op.f("ck_files_scope"), "files",
        "kind = 'plantilla' OR (kind IN ('documento', 'credencial') AND owner_code IS NOT NULL) "
        "OR (kind IN ('material', 'entrega') AND nrc IS NOT NULL AND owner_code IS NOT NULL)",
        schema="lms",
    )

    # --- Casos que abre el alumno desde el portal (mensajes al tutor)
    op.drop_constraint(op.f("ck_cases_channel"), "cases", schema="adm", type_="check")
    op.create_check_constraint(
        op.f("ck_cases_channel"), "cases", _in("channel", ("ventanilla", "correo", "profesor", "tutor", "deteccion", "alumno")), schema="adm",
    )

    # --- Catálogo: claves más largas y categoría
    op.drop_constraint(op.f("ck_request_types_type"), "request_types", schema="adm", type_="check")
    op.alter_column("request_types", "type", type_=sa.String(length=30), schema="adm")
    op.alter_column("requests", "type", type_=sa.String(length=30), schema="adm")
    op.add_column("request_types", sa.Column("category", sa.String(length=12), nullable=True), schema="adm")

    conn = op.get_bind()
    if conn.scalar(sa.text("SELECT count(*) FROM adm.request_types")):
        # Base con datos: se actualiza el catálogo y se convierten las constancias.
        conn.execute(sa.text("UPDATE adm.request_types SET category = 'inscripcion' WHERE type IN ('alta-materia', 'baja-materia')"))
        for type_, category, title, description, cost, days, area in CATALOG:
            conn.execute(sa.text("""
                INSERT INTO adm.request_types (type, category, title, description, cost, processing_days, area_id)
                VALUES (:type, :category, :title, :description, :cost, :days, (SELECT id FROM core.areas WHERE code = :area))
                ON CONFLICT (type) DO UPDATE SET category = EXCLUDED.category, title = EXCLUDED.title,
                    description = EXCLUDED.description, cost = EXCLUDED.cost, processing_days = EXCLUDED.processing_days
            """), {"type": type_, "category": category, "title": title, "description": description,
                   "cost": cost, "days": days, "area": area})
        for kind, new_type in CONSTANCIA_TO_TYPE.items():
            conn.execute(sa.text("""
                UPDATE adm.requests r SET type = :new_type
                FROM adm.request_document_details d
                WHERE d.request_id = r.id AND r.type = 'constancia' AND d.constancia_kind = :kind
            """), {"new_type": new_type, "kind": kind})
        conn.execute(sa.text("DELETE FROM adm.request_types WHERE type = 'constancia'"))

    op.alter_column("request_types", "category", nullable=False, schema="adm")
    op.create_check_constraint(op.f("ck_request_types_type"), "request_types", _in("type", NEW_TYPES), schema="adm")
    op.create_check_constraint(op.f("ck_request_types_category"), "request_types", _in("category", CATEGORIES), schema="adm")

    # --- Documentos: la variante de constancia ya es el tipo
    op.drop_constraint(op.f("ck_request_document_details_kind"), "request_document_details", schema="adm", type_="check")
    op.drop_column("request_document_details", "constancia_kind", schema="adm")

    # --- Detalle de solicitudes varias y aclaraciones
    op.create_table(
        "request_inquiry_details",
        sa.Column("request_id", sa.String(length=13), nullable=False),
        sa.Column("option", sa.String(length=30), nullable=False),
        sa.Column("message", sa.String(length=1000), nullable=False),
        sa.ForeignKeyConstraint(["request_id"], ["adm.requests.id"], name=op.f("fk_request_inquiry_details_request_id"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("request_id", name=op.f("pk_request_inquiry_details")),
        schema="adm",
    )
    # --- Archivos de una solicitud de credencial
    op.create_table(
        "request_credential_details",
        sa.Column("request_id", sa.String(length=13), nullable=False),
        sa.Column("photo_file_id", sa.Uuid(), nullable=False),
        sa.Column("signature_file_id", sa.Uuid(), nullable=False),
        sa.Column("id_card_file_id", sa.Uuid(), nullable=False),
        sa.ForeignKeyConstraint(["request_id"], ["adm.requests.id"], name=op.f("fk_request_credential_details_request_id"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["photo_file_id"], ["lms.files.id"], name=op.f("fk_request_credential_details_photo_file_id")),
        sa.ForeignKeyConstraint(["signature_file_id"], ["lms.files.id"], name=op.f("fk_request_credential_details_signature_file_id")),
        sa.ForeignKeyConstraint(["id_card_file_id"], ["lms.files.id"], name=op.f("fk_request_credential_details_id_card_file_id")),
        sa.PrimaryKeyConstraint("request_id", name=op.f("pk_request_credential_details")),
        schema="adm",
    )


def downgrade() -> None:
    """
    Regresa al esquema anterior. Las constancias vuelven al tipo genérico; las
    solicitudes de tipos que no existían antes (copias, aclaraciones,
    credencial) se BORRAN porque el esquema anterior no puede guardarlas.
    """
    conn = op.get_bind()
    op.drop_table("request_credential_details", schema="adm")
    op.drop_table("request_inquiry_details", schema="adm")

    op.add_column("request_document_details", sa.Column("constancia_kind", sa.String(length=15), nullable=True), schema="adm")
    op.drop_constraint(op.f("ck_request_types_category"), "request_types", schema="adm", type_="check")
    op.drop_constraint(op.f("ck_request_types_type"), "request_types", schema="adm", type_="check")

    if conn.scalar(sa.text("SELECT count(*) FROM adm.request_types")):
        conn.execute(sa.text("""
            INSERT INTO adm.request_types (type, category, title, description, cost, processing_days, area_id)
            VALUES ('constancia', 'documento', 'Constancia',
                    'Constancia de estudios, de calificaciones o de horario, en formato digital o impreso.',
                    85, 2, (SELECT id FROM core.areas WHERE code = 'control-escolar'))
            ON CONFLICT (type) DO NOTHING
        """))
        for kind, new_type in CONSTANCIA_TO_TYPE.items():
            conn.execute(sa.text("""
                UPDATE adm.request_document_details d SET constancia_kind = :kind
                FROM adm.requests r WHERE d.request_id = r.id AND r.type = :new_type
            """), {"kind": kind, "new_type": new_type})
            conn.execute(sa.text("UPDATE adm.requests SET type = 'constancia' WHERE type = :new_type"), {"new_type": new_type})
        gone = tuple(t for t in NEW_TYPES if t not in OLD_TYPES)
        # Las inscripciones no apuntan a estos tipos; los eventos y detalles se borran en cascada.
        conn.execute(sa.text("DELETE FROM adm.requests WHERE type = ANY(:gone)"), {"gone": list(gone)})
        conn.execute(sa.text("DELETE FROM adm.request_types WHERE type = ANY(:gone)"), {"gone": list(gone)})
        conn.execute(sa.text("""
            UPDATE adm.request_types SET title = 'Kardex certificado',
                description = 'Historial académico oficial con firma y sello de Control Escolar.', cost = 180, processing_days = 5
            WHERE type = 'kardex-certificado'
        """))

    op.create_check_constraint(
        op.f("ck_request_document_details_kind"), "request_document_details",
        _in("constancia_kind", tuple(CONSTANCIA_TO_TYPE)), schema="adm",
    )
    op.drop_column("request_types", "category", schema="adm")
    op.alter_column("requests", "type", type_=sa.String(length=20), schema="adm")
    op.alter_column("request_types", "type", type_=sa.String(length=20), schema="adm")
    op.create_check_constraint(op.f("ck_request_types_type"), "request_types", _in("type", OLD_TYPES), schema="adm")

    op.drop_constraint(op.f("ck_cases_channel"), "cases", schema="adm", type_="check")
    conn.execute(sa.text("DELETE FROM adm.cases WHERE channel = 'alumno'"))
    op.create_check_constraint(
        op.f("ck_cases_channel"), "cases", _in("channel", ("ventanilla", "correo", "profesor", "tutor", "deteccion")), schema="adm",
    )

    op.drop_constraint(op.f("ck_files_scope"), "files", schema="lms", type_="check")
    op.drop_constraint(op.f("ck_files_kind"), "files", schema="lms", type_="check")
    conn.execute(sa.text("DELETE FROM lms.files WHERE kind = 'credencial'"))
    op.create_check_constraint(op.f("ck_files_kind"), "files", _in("kind", ("plantilla", "material", "entrega", "documento")), schema="lms")
    op.create_check_constraint(
        op.f("ck_files_scope"), "files",
        "kind = 'plantilla' OR (kind = 'documento' AND owner_code IS NOT NULL) "
        "OR (kind IN ('material', 'entrega') AND nrc IS NOT NULL AND owner_code IS NOT NULL)",
        schema="lms",
    )

    op.drop_column("users", "mobile_phone", schema="core")
    op.drop_column("users", "home_phone", schema="core")
    op.drop_column("users", "alt_email", schema="core")
