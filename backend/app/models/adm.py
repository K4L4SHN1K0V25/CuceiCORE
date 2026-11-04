"""
Modelos del esquema `adm` (gestión administrativa): trámites con su
detalle e historial, y casos de problemáticas con su bitácora.

Diseño: docs/PropuestaBASEDATOS.md §3.4 y §6 (sección ADM).
"""
from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    CHAR,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    UniqueConstraint,
    Uuid,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import SCHEMA_ADM, Base, check_in
from app.models.core import Area, User

#: Documentos con costo que se piden desde "Solicitud de documentos", en el
#: orden del catálogo (frontend: DOCUMENT_TYPES). Llevan referencia de pago.
DOCUMENT_TYPES = (
    "copia-acta", "copia-certificado", "copia-dictamen", "constancia-calificaciones", "constancia-horario",
    "constancia-ficha", "constancia-beca", "constancia-estudios", "kardex-certificado",
)
#: Copias certificadas de documentos del archivo: solo se entregan impresas y no generan PDF.
CERTIFIED_COPY_TYPES = ("copia-acta", "copia-certificado", "copia-dictamen")
#: Solicitudes varias y aclaraciones (frontend: INQUIRY_TYPES).
INQUIRY_TYPES = ("aclaracion-estatus", "condonacion", "recuperacion-nip", "baja-voluntaria", "uniqueid")
#: Trámites del Reglamento General de Evaluación y Promoción de Alumnos (frontend: ArticleType).
ARTICLE_TYPES = ("articulo-33", "articulo-34", "articulo-35")
#: Opciones de cada solicitud varia, como la segunda lista de SIATCE (frontend: INQUIRY_OPTIONS).
INQUIRY_OPTIONS = {
    "aclaracion-estatus": {
        "articulo-34": "Alumno en artículo 34", "articulo-33": "Baja por artículo 33",
        "baja-administrativa": "Baja administrativa", "egresado": "Egresado",
    },
    "condonacion": {"economica": "Situación económica", "salud": "Enfermedad o accidente", "familiar": "Situación familiar"},
    "recuperacion-nip": {"olvido": "Olvidé mi NIP", "bloqueo": "Mi cuenta de SIIAU está bloqueada"},
    "baja-voluntaria": {"temporal": "Baja temporal", "definitiva": "Baja definitiva con retiro de documentos"},
    "uniqueid": {"nuevo": "Primera vez", "reposicion": "Reposición o restablecimiento"},
}
#: Trámites disponibles (frontend: RequestType).
REQUEST_TYPES = (*DOCUMENT_TYPES, *INQUIRY_TYPES, *ARTICLE_TYPES, "credencial", "alta-materia", "baja-materia")
#: Grupo de cada trámite en el portal (frontend: RequestCategory).
REQUEST_CATEGORIES = ("documento", "aclaracion", "articulo", "credencial", "inscripcion")
#: Ciclo de vida de una solicitud (frontend: RequestStatus).
REQUEST_STATUSES = ("enviada", "en-revision", "aprobada", "rechazada", "cancelada")
#: Formato de entrega de un documento (frontend: DeliveryFormat).
DELIVERY_FORMATS = ("digital", "impreso")
#: Estado de una orden de pago de colegiatura; "vencida" no se guarda: se deriva de la fecha límite.
TUITION_STATUSES = ("pendiente", "por-conciliar", "pagada", "condonada")
#: Cómo se pagó una orden: tarjeta se acredita al momento; transferencia y banco esperan conciliación.
PAYMENT_METHODS = ("tarjeta", "transferencia", "banco", "ventanilla")
#: Áreas que atienden casos (frontend: CaseCategory).
CASE_CATEGORIES = ("control-escolar", "coordinacion", "tutorias")
#: Urgencia de un caso (frontend: CasePriority).
CASE_PRIORITIES = ("urgente", "alta", "media", "baja")
#: Ciclo de vida de un caso (frontend: CaseStatus).
CASE_STATUSES = ("abierto", "en-seguimiento", "resuelto")
#: Medio por el que llegó un caso (frontend: CaseChannel).
CASE_CHANNELS = ("ventanilla", "correo", "profesor", "tutor", "deteccion", "alumno")
#: Tipo de registro de la bitácora (frontend: CaseEventKind).
CASE_EVENT_KINDS = ("creacion", "nota", "estado", "prioridad", "asignacion", "compromiso")


class RequestType(Base):
    """Catálogo de trámites: costo, plazo y área que los resuelve."""

    __tablename__ = "request_types"
    __table_args__ = (
        CheckConstraint("cost >= 0", name="cost"),
        CheckConstraint(check_in("type", REQUEST_TYPES), name="type"),
        CheckConstraint(check_in("category", REQUEST_CATEGORIES), name="category"),
        {"schema": SCHEMA_ADM},
    )

    type: Mapped[str] = mapped_column(String(30), primary_key=True)
    category: Mapped[str] = mapped_column(String(12))
    title: Mapped[str] = mapped_column(String(60))
    description: Mapped[str] = mapped_column(String(300))
    #: Costo en MXN (0 = sin costo).
    cost: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    #: Días hábiles estimados de respuesta.
    processing_days: Mapped[int] = mapped_column(SmallInteger)
    area_id: Mapped[int] = mapped_column(SmallInteger, ForeignKey("core.areas.id"))
    is_enabled: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))

    area: Mapped[Area] = relationship()


class Request(Base):
    """
    Solicitud de trámite (datos comunes). Los datos propios de cada tipo están
    en `document_details` (constancias, copias, kardex), `inquiry_details`
    (aclaraciones), `article_details` (artículos 33, 34 y 35),
    `credential_details` (credencial) o `enrollment_details` (alta, baja).
    """

    __tablename__ = "requests"
    __table_args__ = (
        CheckConstraint(check_in("status", REQUEST_STATUSES), name="status"),
        CheckConstraint("id ~ '^TR-[0-9]{4}-[0-9]{5}$'", name="id"),
        Index("ix_requests_student_code", "student_code", text("created_at DESC")),
        # Bandeja del administrativo: filtra por estado y tipo.
        Index("ix_requests_status", "status", "type", "created_at"),
        {"schema": SCHEMA_ADM},
    )

    #: Folio, p. ej. 'TR-2026-00019' (se genera con core.next_folio).
    id: Mapped[str] = mapped_column(String(13), primary_key=True)
    student_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    type: Mapped[str] = mapped_column(String(30), ForeignKey("adm.request_types.type"))
    status: Mapped[str] = mapped_column(String(12), server_default=text("'enviada'"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    #: Lo actualiza el trigger core.set_updated_at.
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    #: PDF oficial guardado al aprobar una constancia o un kardex certificado
    #: (lms.files, kind 'documento'). Así el documento emitido no cambia si
    #: después cambian los datos del alumno. None en altas, bajas y pendientes.
    document_file_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("lms.files.id"))

    student: Mapped[User] = relationship()
    request_type: Mapped[RequestType] = relationship()
    document_details: Mapped[RequestDocumentDetails | None] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )
    enrollment_details: Mapped[RequestEnrollmentDetails | None] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )
    inquiry_details: Mapped[RequestInquiryDetails | None] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )
    credential_details: Mapped[RequestCredentialDetails | None] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )
    article_details: Mapped[RequestArticleDetails | None] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )
    #: Línea de tiempo, de la más antigua a la más reciente.
    events: Mapped[list[RequestEvent]] = relationship(
        order_by="RequestEvent.at", cascade="all, delete-orphan", passive_deletes=True
    )


class RequestDocumentDetails(Base):
    """Detalle de un documento (constancia, copia certificada o kardex certificado)."""

    __tablename__ = "request_document_details"
    __table_args__ = (
        CheckConstraint("copies BETWEEN 1 AND 3", name="copies"),
        CheckConstraint(check_in("format", DELIVERY_FORMATS), name="format"),
        {"schema": SCHEMA_ADM},
    )

    request_id: Mapped[str] = mapped_column(
        String(13), ForeignKey("adm.requests.id", ondelete="CASCADE"), primary_key=True
    )
    #: Para qué se requiere (beca, trabajo, IMSS…).
    purpose: Mapped[str] = mapped_column(String(120))
    copies: Mapped[int] = mapped_column(SmallInteger)
    format: Mapped[str] = mapped_column(String(8))


class RequestEnrollmentDetails(Base):
    """Detalle de un alta o una baja de materia."""

    __tablename__ = "request_enrollment_details"
    __table_args__ = (
        Index("ix_request_enrollment_details_nrc", "nrc"),
        {"schema": SCHEMA_ADM},
    )

    request_id: Mapped[str] = mapped_column(
        String(13), ForeignKey("adm.requests.id", ondelete="CASCADE"), primary_key=True
    )
    course_key: Mapped[str] = mapped_column(String(10), ForeignKey("acad.courses.key"))
    #: NRC del grupo en el que se pide el alta o del que se pide la baja.
    nrc: Mapped[str] = mapped_column(CHAR(6), ForeignKey("acad.class_groups.nrc"))
    reason: Mapped[str] = mapped_column(String(500))


class RequestInquiryDetails(Base):
    """Detalle de una solicitud varia o aclaración: opción elegida y mensaje del alumno."""

    __tablename__ = "request_inquiry_details"
    __table_args__ = ({"schema": SCHEMA_ADM},)

    request_id: Mapped[str] = mapped_column(
        String(13), ForeignKey("adm.requests.id", ondelete="CASCADE"), primary_key=True
    )
    #: Opción del tipo (p. ej. 'articulo-34'); la lista válida la revisa la API.
    option: Mapped[str] = mapped_column(String(30))
    message: Mapped[str] = mapped_column(String(1000))


class RequestCredentialDetails(Base):
    """Archivos de una solicitud de credencial (lms.files, kind 'credencial')."""

    __tablename__ = "request_credential_details"
    __table_args__ = ({"schema": SCHEMA_ADM},)

    request_id: Mapped[str] = mapped_column(
        String(13), ForeignKey("adm.requests.id", ondelete="CASCADE"), primary_key=True
    )
    photo_file_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("lms.files.id"))
    signature_file_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("lms.files.id"))
    id_card_file_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("lms.files.id"))


class RequestArticleDetails(Base):
    """Detalle de una solicitud por artículo 33, 34 o 35: materias adeudadas, escrito y dictamen."""

    __tablename__ = "request_article_details"
    __table_args__ = ({"schema": SCHEMA_ADM},)

    request_id: Mapped[str] = mapped_column(
        String(13), ForeignKey("adm.requests.id", ondelete="CASCADE"), primary_key=True
    )
    #: Materias que adeudaba al solicitar: [{key, name}] (copia fija, el kardex puede cambiar).
    courses: Mapped[list] = mapped_column(JSONB)
    #: Escrito del alumno con sus argumentos.
    message: Mapped[str] = mapped_column(String(2000))
    #: Número de dictamen del Consejo de Centro (artículos 34 y 35 aprobados).
    dictamen: Mapped[str | None] = mapped_column(String(40))


class RequestEvent(Base):
    """Cambio de estado de una solicitud (una fila por transición)."""

    __tablename__ = "request_events"
    __table_args__ = (
        CheckConstraint(check_in("status", REQUEST_STATUSES), name="status"),
        Index("ix_request_events_request_id", "request_id", "at"),
        {"schema": SCHEMA_ADM},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    request_id: Mapped[str] = mapped_column(String(13), ForeignKey("adm.requests.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(String(12))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    by_code: Mapped[str | None] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    #: Lo que ve el alumno: 'Control Escolar' o su propio nombre.
    by_label: Mapped[str] = mapped_column(String(120))
    #: Comentario opcional (obligatorio al rechazar; lo valida el servicio).
    note: Mapped[str | None] = mapped_column(String(500))


class StudentStatusEvent(Base):
    """Cambio de la situación escolar de un alumno: quién, cuándo, por qué y por qué trámite."""

    __tablename__ = "student_status_events"
    __table_args__ = (
        Index("ix_student_status_events_student_code", "student_code", "at"),
        {"schema": SCHEMA_ADM},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    student_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    previous_status: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    by_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    by_label: Mapped[str] = mapped_column(String(120))
    note: Mapped[str] = mapped_column(String(500))
    #: Solicitud que originó el cambio; None si lo aplicó directamente el administrativo.
    request_id: Mapped[str | None] = mapped_column(String(13), ForeignKey("adm.requests.id", ondelete="SET NULL"))


class TuitionPeriod(Base):
    """Aranceles y fecha límite de la colegiatura de un calendario (los define el administrativo)."""

    __tablename__ = "tuition_periods"
    __table_args__ = (
        CheckConstraint("tuition_amount >= 0 AND hologram_amount >= 0", name="amounts"),
        {"schema": SCHEMA_ADM},
    )

    calendar: Mapped[str] = mapped_column(CHAR(5), ForeignKey("acad.calendars.code"), primary_key=True)
    tuition_amount: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    hologram_amount: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    due_on: Mapped[date] = mapped_column(Date)


class TuitionOrder(Base):
    """Orden de pago de un alumno en un calendario, con sus importes y su fecha límite propios."""

    __tablename__ = "tuition_orders"
    __table_args__ = (
        CheckConstraint(check_in("status", TUITION_STATUSES), name="status"),
        CheckConstraint("method IS NULL OR " + check_in("method", PAYMENT_METHODS), name="method"),
        CheckConstraint("id ~ '^OP-[0-9]{4}-[0-9]{5}$'", name="id"),
        # Una sola orden por alumno y calendario: generar dos veces no duplica cobros.
        UniqueConstraint("student_code", "calendar"),
        Index("ix_tuition_orders_calendar", "calendar", "status"),
        {"schema": SCHEMA_ADM},
    )

    #: Folio, p. ej. 'OP-2026-00003' (se genera con core.next_folio).
    id: Mapped[str] = mapped_column(String(13), primary_key=True)
    student_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    calendar: Mapped[str] = mapped_column(CHAR(5), ForeignKey("acad.calendars.code"))
    tuition_amount: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    hologram_amount: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    #: Fecha límite de esta orden (una prórroga solo mueve la del alumno).
    due_on: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(13), server_default=text("'pendiente'"))
    method: Mapped[str | None] = mapped_column(String(13))
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    #: Lo acreditado y lo condonado: el saldo sale de restarlos a la colegiatura
    #: más los trámites con costo del calendario, que pueden aumentar después de pagar.
    paid_amount: Mapped[Decimal] = mapped_column(Numeric(8, 2), server_default=text("0"))
    waived_amount: Mapped[Decimal] = mapped_column(Numeric(8, 2), server_default=text("0"))
    #: Importe del pago por conciliar; lo que se pida mientras tanto no entra en él.
    reported_amount: Mapped[Decimal | None] = mapped_column(Numeric(8, 2))

    #: Línea de tiempo, de la más antigua a la más reciente.
    events: Mapped[list[TuitionEvent]] = relationship(
        order_by="TuitionEvent.at", cascade="all, delete-orphan", passive_deletes=True
    )


class TuitionEvent(Base):
    """Movimiento de una orden de pago (auditoría: emisión, pago, conciliación, prórroga, condonación)."""

    __tablename__ = "tuition_events"
    __table_args__ = (
        Index("ix_tuition_events_order_id", "order_id", "at"),
        {"schema": SCHEMA_ADM},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    order_id: Mapped[str] = mapped_column(String(13), ForeignKey("adm.tuition_orders.id", ondelete="CASCADE"))
    #: Texto del movimiento, p. ej. 'Pago conciliado'.
    title: Mapped[str] = mapped_column(String(80))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    by_label: Mapped[str] = mapped_column(String(120))
    note: Mapped[str | None] = mapped_column(String(500))


class CaseTopic(Base):
    """Tema de problemática dentro de un área (catálogo administrable)."""

    __tablename__ = "case_topics"
    __table_args__ = (
        CheckConstraint(check_in("category", CASE_CATEGORIES), name="category"),
        UniqueConstraint("category", "name"),
        {"schema": SCHEMA_ADM},
    )

    id: Mapped[int] = mapped_column(SmallInteger, Identity(always=False), primary_key=True)
    category: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(80))
    is_enabled: Mapped[bool] = mapped_column(Boolean, server_default=text("true"))


class Case(Base):
    """Caso de problemática escolar que atiende el personal administrativo."""

    __tablename__ = "cases"
    __table_args__ = (
        CheckConstraint(check_in("priority", CASE_PRIORITIES), name="priority"),
        CheckConstraint(check_in("status", CASE_STATUSES), name="status"),
        CheckConstraint(check_in("channel", CASE_CHANNELS), name="channel"),
        CheckConstraint("id ~ '^CS-[0-9]{4}-[0-9]{4}$'", name="id"),
        # Un caso resuelto siempre tiene la descripción de la solución.
        CheckConstraint("status <> 'resuelto' OR resolution IS NOT NULL", name="resolution"),
        Index("ix_cases_status", "status", "priority", "due_at"),
        Index("ix_cases_student_code", "student_code", postgresql_where=text("student_code IS NOT NULL")),
        Index("ix_cases_assignee_code", "assignee_code", "status"),
        {"schema": SCHEMA_ADM},
    )

    #: Folio, p. ej. 'CS-2026-0036' (se genera con core.next_folio).
    id: Mapped[str] = mapped_column(String(12), primary_key=True)
    title: Mapped[str] = mapped_column(String(120))
    topic_id: Mapped[int] = mapped_column(SmallInteger, ForeignKey("adm.case_topics.id"))
    priority: Mapped[str] = mapped_column(String(8))
    status: Mapped[str] = mapped_column(String(15), server_default=text("'abierto'"))
    #: Alumno relacionado; None si el caso es de un grupo o general.
    student_code: Mapped[str | None] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    reported_by: Mapped[str] = mapped_column(String(120))
    channel: Mapped[str] = mapped_column(String(12))
    description: Mapped[str] = mapped_column(String(2000))
    #: Administrativo responsable; None = sin asignar.
    assignee_code: Mapped[str | None] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    created_by: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    #: Lo actualiza el trigger core.set_updated_at.
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    #: Fecha compromiso de solución.
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolution: Mapped[str | None] = mapped_column(String(1000))

    topic: Mapped[CaseTopic] = relationship()
    student: Mapped[User | None] = relationship(foreign_keys=[student_code])
    assignee: Mapped[User | None] = relationship(foreign_keys=[assignee_code])
    #: Bitácora, del registro más antiguo al más reciente.
    log: Mapped[list[CaseEvent]] = relationship(
        order_by="CaseEvent.at", cascade="all, delete-orphan", passive_deletes=True
    )


class CaseEvent(Base):
    """Registro de la bitácora de un caso (nota o cambio de campo)."""

    __tablename__ = "case_events"
    __table_args__ = (
        CheckConstraint(check_in("kind", CASE_EVENT_KINDS), name="kind"),
        Index("ix_case_events_case_id", "case_id", "at"),
        {"schema": SCHEMA_ADM},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    case_id: Mapped[str] = mapped_column(String(12), ForeignKey("adm.cases.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(12))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    by_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    text: Mapped[str] = mapped_column(String(1000))
