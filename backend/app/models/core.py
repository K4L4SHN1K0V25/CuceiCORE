"""
Modelos del esquema `core`: personas, roles, acceso y folios.

Diseño: docs/PropuestaBASEDATOS.md §3.1 y §6 (sección CORE).
"""
from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import (
    ARRAY,
    BigInteger,
    Boolean,
    CHAR,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import INET
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import SCHEMA_CORE, Base, check_in

#: Roles del sistema (frontend: types/roles.ts).
ROLES = ("alumno", "profesor", "admin")
#: Tipos de unidad institucional.
AREA_KINDS = ("departamento", "coordinacion", "servicio")
#: Origen de un cambio de calificación auditado.
GRADE_SOURCES = ("entrega", "kardex")
#: Tipos de aviso: grupo asignado, propuesta de horario, turno, invitación al aula, colegiatura y situación escolar.
NOTIFICATION_KINDS = ("asignacion", "propuesta", "turno", "invitacion", "pago", "situacion")


class Area(Base):
    """Unidad de la institución: departamento, coordinación o área de servicio."""

    __tablename__ = "areas"
    __table_args__ = (
        CheckConstraint(check_in("kind", AREA_KINDS), name="kind"),
        {"schema": SCHEMA_CORE},
    )

    id: Mapped[int] = mapped_column(SmallInteger, Identity(always=False), primary_key=True)
    #: Clave estable para el código, p. ej. 'control-escolar'.
    code: Mapped[str] = mapped_column(String(30), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    kind: Mapped[str] = mapped_column(String(15))


class User(Base):
    """
    Persona del sistema (alumno, profesor o administrativo). Quien no inicia
    sesión (profesor o compañero sin cuenta) tiene `password_hash = None`.
    """

    __tablename__ = "users"
    __table_args__ = (
        # El código es de exactamente 9 dígitos (el login lo exige).
        CheckConstraint("code ~ '^[0-9]{9}$'", name="code"),
        # Una cuenta con acceso necesita un correo asociado.
        CheckConstraint("password_hash IS NULL OR email IS NOT NULL", name="email"),
        # Correo único sin distinguir mayúsculas, solo entre quienes lo tienen.
        Index(
            "uq_users_email",
            func.lower(text("email")),
            unique=True,
            postgresql_where=text("email IS NOT NULL"),
        ),
        {"schema": SCHEMA_CORE},
    )

    code: Mapped[str] = mapped_column(CHAR(9), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str | None] = mapped_column(String(254))
    #: Datos de contacto que la persona actualiza desde su perfil.
    alt_email: Mapped[str | None] = mapped_column(String(254))
    home_phone: Mapped[str | None] = mapped_column(String(15))
    mobile_phone: Mapped[str | None] = mapped_column(String(15))
    #: Hash Argon2id; None = sin acceso a la plataforma.
    password_hash: Mapped[str | None] = mapped_column(String(255))
    area_id: Mapped[int | None] = mapped_column(SmallInteger, ForeignKey("core.areas.id"))
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    #: Lo actualiza el trigger core.set_updated_at (migración inicial).
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    area: Mapped[Area | None] = relationship()
    #: Roles de la persona; se borran junto con ella.
    roles: Mapped[list[UserRole]] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class UserRole(Base):
    """Rol de una persona. `is_primary` marca el dashboard al iniciar sesión."""

    __tablename__ = "user_roles"
    __table_args__ = (
        CheckConstraint(check_in("role", ROLES), name="role"),
        # Exactamente un rol principal por persona.
        Index("uq_user_roles_primary", "user_code", unique=True, postgresql_where=text("is_primary")),
        {"schema": SCHEMA_CORE},
    )

    user_code: Mapped[str] = mapped_column(
        CHAR(9), ForeignKey("core.users.code", ondelete="CASCADE"), primary_key=True
    )
    role: Mapped[str] = mapped_column(String(10), primary_key=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))

    user: Mapped[User] = relationship(back_populates="roles")


class AuthSession(Base):
    """Token emitido (claim `jti`). Permite revocarlo antes de que expire."""

    __tablename__ = "auth_sessions"
    __table_args__ = (
        CheckConstraint("issued_at < expires_at", name="dates"),
        Index("ix_auth_sessions_user_code", "user_code", "expires_at"),
        {"schema": SCHEMA_CORE},
    )

    jti: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    user_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code", ondelete="CASCADE"))
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    #: Momento del logout o de la revocación; None = vigente.
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ip: Mapped[str | None] = mapped_column(INET)
    user_agent: Mapped[str | None] = mapped_column(String(300))


class LoginAttempt(Base):
    """
    Intento de inicio de sesión (para limitar intentos por código e IP).
    `user_code` no lleva FK: se guarda lo que se tecleó, exista o no.
    """

    __tablename__ = "login_attempts"
    __table_args__ = (
        Index("ix_login_attempts_user_code", "user_code", "attempted_at"),
        Index("ix_login_attempts_ip", "ip", "attempted_at"),
        {"schema": SCHEMA_CORE},
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=False), primary_key=True)
    user_code: Mapped[str] = mapped_column(String(20))
    attempted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    ip: Mapped[str | None] = mapped_column(INET)
    succeeded: Mapped[bool] = mapped_column(Boolean)


class FolioCounter(Base):
    """
    Consecutivo de folios por prefijo y año (TR-2026-00019, CS-2026-0036).
    Se usa a través de la función SQL `core.next_folio(prefijo, año)`.
    """

    __tablename__ = "folio_counters"
    __table_args__ = {"schema": SCHEMA_CORE}

    #: 'TR' trámites | 'CS' casos.
    prefix: Mapped[str] = mapped_column(String(4), primary_key=True)
    year: Mapped[int] = mapped_column(SmallInteger, primary_key=True)
    #: Número que se entregará la próxima vez.
    next_value: Mapped[int] = mapped_column(Integer, server_default=text("1"))


class GradeAudit(Base):
    """
    Bitácora de cambios de calificación (decisión #4 del diseño). La llenan
    los triggers `core.audit_grade` de `lms.submissions` y `acad.kardex_entries`;
    el backend nunca escribe aquí directamente.

    Quién hizo el cambio: el backend debe ejecutar
    `SET LOCAL app.user_code = '<código>'` en la transacción; si no lo hace, en
    entregas se usa `graded_by`. No lleva llaves foráneas a la tarea ni al
    kardex para conservar el historial aunque esos registros se borren.
    """

    __tablename__ = "grade_audit"
    __table_args__ = (
        CheckConstraint(check_in("source", GRADE_SOURCES), name="source"),
        Index("ix_grade_audit_student_code", "student_code", "changed_at"),
        {"schema": SCHEMA_CORE},
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=False), primary_key=True)
    #: 'entrega' (lms.submissions) o 'kardex' (acad.kardex_entries).
    source: Mapped[str] = mapped_column(String(10))
    #: Actividad calificada (solo en 'entrega').
    task_id: Mapped[int | None] = mapped_column(Integer)
    #: Registro del kardex (solo en 'kardex').
    kardex_id: Mapped[int | None] = mapped_column(Integer)
    student_code: Mapped[str] = mapped_column(CHAR(9))
    #: None = no tenía calificación (alta del registro).
    old_grade: Mapped[int | None] = mapped_column(SmallInteger)
    #: None = se retiró la calificación o se borró el registro.
    new_grade: Mapped[int | None] = mapped_column(SmallInteger)
    changed_by: Mapped[str | None] = mapped_column(CHAR(9))
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class News(Base):
    """Noticia pública del carrusel del inicio de sesión."""

    __tablename__ = "news"
    __table_args__ = (
        # Se abre como enlace en una página pública: solo direcciones web.
        CheckConstraint("href ~ '^https?://'", name="href"),
        {"schema": SCHEMA_CORE},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    section: Mapped[str] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(120))
    summary: Mapped[str] = mapped_column(String(300))
    href: Mapped[str] = mapped_column(String(300))
    is_published: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Notification(Base):
    """Aviso para una persona (campana del portal); `read_at = None` = sin leer."""

    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint(check_in("kind", NOTIFICATION_KINDS), name="kind"),
        Index("ix_notifications_user_code", "user_code", "created_at"),
        {"schema": SCHEMA_CORE},
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=False), primary_key=True)
    user_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(12))
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(String(300))
    #: Ruta del portal a la que lleva el aviso.
    href: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Mail(Base):
    """
    Correo interno simulado (no sale a internet). Un envío de 1 a N personas
    deja una fila por destinatario; las filas de un envío comparten remitente
    y `created_at`. `sender_code = None` = lo envió el sistema.
    """

    __tablename__ = "mails"
    __table_args__ = (
        Index("ix_mails_recipient_code", "recipient_code", "created_at"),
        Index("ix_mails_sender_code", "sender_code", "created_at"),
        {"schema": SCHEMA_CORE},
    )

    id: Mapped[int] = mapped_column(BigInteger, Identity(always=False), primary_key=True)
    sender_code: Mapped[str | None] = mapped_column(CHAR(9), ForeignKey("core.users.code", ondelete="CASCADE"))
    recipient_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code", ondelete="CASCADE"))
    subject: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(Text)
    #: Claves de almacenamiento de los adjuntos (`core/storage.py`); el último tramo es el nombre del archivo.
    file_paths: Mapped[list[str]] = mapped_column(ARRAY(String(300)), server_default=text("'{}'"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
