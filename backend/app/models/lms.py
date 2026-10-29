"""
Modelos del esquema `lms` (aula virtual): archivos, actividades, material
adjunto, entregas y avisos.

Diseño: docs/PropuestaBASEDATOS.md §3.3 y §6 (sección LMS).
"""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    CHAR,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Identity,
    Index,
    Integer,
    LargeBinary,
    SmallInteger,
    String,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import SCHEMA_LMS, Base, check_in
from app.models.acad import ClassGroup
from app.models.core import User

#: Tipo de archivo; define quién puede descargarlo.
FILE_KINDS = ("plantilla", "material", "entrega", "documento", "credencial")
#: Modalidad de la actividad (frontend: TaskMode).
TASK_MODES = ("online", "presencial")
#: Categoría de evaluación (frontend: TaskCategory).
TASK_CATEGORIES = ("Tarea", "Práctica", "Examen", "Proyecto", "Participación")
#: Tamaño máximo de un archivo: 5 MB (frontend: config/lms.ts).
MAX_FILE_BYTES = 5 * 1024 * 1024


class File(Base):
    """
    Metadatos de un archivo. El contenido vive en un almacenamiento de objetos
    bajo `storage_key`.
      - plantilla: institucional, la descarga cualquiera con sesión.
      - material: adjunto de una actividad; profesor y alumnos del grupo.
      - entrega: archivo de un alumno; el alumno y el profesor del grupo.
      - documento: PDF oficial emitido al aprobar un trámite (constancia,
        kardex); lo descargan el alumno dueño y el personal administrativo.
      - credencial: foto, firma o identificación que sube el alumno para su
        credencial; mismas reglas de descarga que un documento.
    """

    __tablename__ = "files"
    __table_args__ = (
        CheckConstraint(f"size_bytes BETWEEN 0 AND {MAX_FILE_BYTES}", name="size"),
        CheckConstraint("octet_length(sha256) = 32", name="sha256"),
        CheckConstraint(check_in("kind", FILE_KINDS), name="kind"),
        # Material y entregas pertenecen a un grupo y a quien los subió; un
        # documento emitido pertenece al alumno (sin grupo).
        CheckConstraint(
            "kind = 'plantilla' "
            "OR (kind IN ('documento', 'credencial') AND owner_code IS NOT NULL) "
            "OR (kind IN ('material', 'entrega') AND nrc IS NOT NULL AND owner_code IS NOT NULL)",
            name="scope",
        ),
        Index("ix_files_nrc", "nrc", "kind"),
        {"schema": SCHEMA_LMS},
    )

    #: Id no adivinable; con él se descarga por /api/archivos/[id].
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, server_default=text("gen_random_uuid()"))
    name: Mapped[str] = mapped_column(String(255))
    size_bytes: Mapped[int] = mapped_column(Integer)
    mime_type: Mapped[str] = mapped_column(String(100))
    storage_key: Mapped[str] = mapped_column(String(400), unique=True)
    #: Huella SHA-256 (32 bytes) para integridad y detección de duplicados.
    sha256: Mapped[bytes | None] = mapped_column(LargeBinary)
    kind: Mapped[str] = mapped_column(String(10))
    owner_code: Mapped[str | None] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    nrc: Mapped[str | None] = mapped_column(CHAR(6), ForeignKey("acad.class_groups.nrc"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Task(Base):
    """Actividad evaluable. Publicar en varios grupos crea una fila por grupo."""

    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint(check_in("mode", TASK_MODES), name="mode"),
        CheckConstraint(check_in("category", TASK_CATEGORIES), name="category"),
        CheckConstraint("weight BETWEEN 0 AND 100", name="weight"),
        Index("ix_tasks_nrc", "nrc", "due_at"),
        {"schema": SCHEMA_LMS},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    nrc: Mapped[str] = mapped_column(CHAR(6), ForeignKey("acad.class_groups.nrc"))
    title: Mapped[str] = mapped_column(String(120))
    #: Instrucciones en texto plano (se respetan los saltos de línea).
    description: Mapped[str] = mapped_column(String(4000))
    mode: Mapped[str] = mapped_column(String(10))
    category: Mapped[str] = mapped_column(String(15))
    #: Ponderación: % de la calificación final (la suma por grupo ≤ 100, la valida el servicio).
    weight: Mapped[int] = mapped_column(SmallInteger)
    due_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    #: Lo actualiza el trigger core.set_updated_at.
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    group: Mapped[ClassGroup] = relationship()
    #: Material adjunto (N : M con archivos).
    attachments: Mapped[list[File]] = relationship(secondary="lms.task_attachments")
    #: Entregas y calificaciones; se borran junto con la actividad.
    submissions: Mapped[list[Submission]] = relationship(
        back_populates="task", cascade="all, delete-orphan", passive_deletes=True
    )


class TaskAttachment(Base):
    """Archivo adjunto a una actividad (material o plantilla)."""

    __tablename__ = "task_attachments"
    __table_args__ = {"schema": SCHEMA_LMS}

    task_id: Mapped[int] = mapped_column(Integer, ForeignKey("lms.tasks.id", ondelete="CASCADE"), primary_key=True)
    file_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("lms.files.id"), primary_key=True)


class Submission(Base):
    """
    Entrega o calificación de un alumno en una actividad. Solo existe si hubo
    interacción. En presenciales la crea el profesor al calificar (sin
    `submitted_at` ni archivos).
    """

    __tablename__ = "submissions"
    __table_args__ = (
        CheckConstraint("grade BETWEEN 0 AND 100", name="grade"),
        # Calificación, fecha y autor de la calificación van juntos.
        CheckConstraint(
            "(grade IS NULL AND graded_at IS NULL AND graded_by IS NULL) OR "
            "(grade IS NOT NULL AND graded_at IS NOT NULL AND graded_by IS NOT NULL)",
            name="graded",
        ),
        # Una fila sin entrega solo tiene sentido si ya está calificada.
        CheckConstraint("submitted_at IS NOT NULL OR grade IS NOT NULL", name="content"),
        Index("ix_submissions_student_code", "student_code", postgresql_include=["grade", "submitted_at"]),
        {"schema": SCHEMA_LMS},
    )

    task_id: Mapped[int] = mapped_column(Integer, ForeignKey("lms.tasks.id", ondelete="CASCADE"), primary_key=True)
    student_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"), primary_key=True)
    #: Comentario privado del alumno al entregar.
    comment: Mapped[str | None] = mapped_column(String(500))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    grade: Mapped[int | None] = mapped_column(SmallInteger)
    feedback: Mapped[str | None] = mapped_column(String(500))
    graded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    graded_by: Mapped[str | None] = mapped_column(CHAR(9), ForeignKey("core.users.code"))

    task: Mapped[Task] = relationship(back_populates="submissions")
    student: Mapped[User] = relationship(foreign_keys=[student_code])
    #: Archivos entregados (cada archivo pertenece a una sola entrega).
    files: Mapped[list[File]] = relationship(secondary="lms.submission_files")


class SubmissionFile(Base):
    """Archivo que forma parte de una entrega."""

    __tablename__ = "submission_files"
    __table_args__ = (
        ForeignKeyConstraint(
            ["task_id", "student_code"],
            ["lms.submissions.task_id", "lms.submissions.student_code"],
            ondelete="CASCADE",
        ),
        {"schema": SCHEMA_LMS},
    )

    task_id: Mapped[int] = mapped_column(Integer, primary_key=True)
    student_code: Mapped[str] = mapped_column(CHAR(9), primary_key=True)
    file_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("lms.files.id"), primary_key=True, unique=True)


class Announcement(Base):
    """Aviso del tablón de un grupo. `task_id` = aviso automático de una actividad."""

    __tablename__ = "announcements"
    __table_args__ = (
        Index("ix_announcements_nrc", "nrc", text("created_at DESC")),
        {"schema": SCHEMA_LMS},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    nrc: Mapped[str] = mapped_column(CHAR(6), ForeignKey("acad.class_groups.nrc"))
    author_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    body: Mapped[str] = mapped_column(String(2000))
    #: Si se borra la actividad, el aviso se conserva sin la referencia.
    task_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("lms.tasks.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    author: Mapped[User] = relationship()
