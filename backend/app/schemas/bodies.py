"""
Esquemas de los cuerpos que recibe la API (docs/PropuestaBACKEND.md §6).

Los límites son los mismos que valida el frontend con Zod antes de llamar a
la API; aquí se vuelven a exigir porque nunca se confía en el cliente. Las
reglas que dependen de datos (cupo, traslapes, ponderaciones...) están en
`app/services`.
"""
import re
from typing import Annotated, Literal

from pydantic import AwareDatetime, Field, field_validator, StringConstraints, TypeAdapter, ValidationError, ValidationInfo, model_validator

from app.core.errors import ApiError, validation_field_errors
from app.models.adm import CERTIFIED_COPY_TYPES, DOCUMENT_TYPES, INQUIRY_OPTIONS, INQUIRY_TYPES
from app.schemas.base import CamelModel
from app.services.academic import to_minutes


def text(min_length: int = 0, max_length: int | None = None):
    """Texto sin espacios sobrantes con límites de longitud."""
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)]


# ============================================================ Autenticación


class LoginBody(CamelModel):
    """`POST /auth/login` (el formato del código se valida en el endpoint con su mensaje)."""

    code: str
    password: str


# ============================================================ Trámites


#: Tipos de documento como `Literal` (el discriminador de la unión necesita valores fijos).
DocumentType = Literal[DOCUMENT_TYPES]  # type: ignore[valid-type]
InquiryType = Literal[INQUIRY_TYPES]  # type: ignore[valid-type]


class DocumentBody(CamelModel):
    """Un documento (constancia, copia certificada o kardex certificado)."""

    type: DocumentType
    purpose: text(3, 120)
    copies: int = Field(ge=1, le=3)
    format: Literal["digital", "impreso"]

    @field_validator("format")
    @classmethod
    def _printed_copies(cls, value: str, info: ValidationInfo) -> str:
        """`type` se valida antes (va primero), así el error queda en el campo `format`."""
        if info.data.get("type") in CERTIFIED_COPY_TYPES and value != "impreso":
            raise ValueError("Las copias certificadas solo se entregan impresas en ventanilla.")
        return value


class DocumentItem(CamelModel):
    """Un renglón del carrito de documentos: tipo y cantidad."""

    type: DocumentType
    copies: int = Field(ge=1, le=3)


class DocumentBatchBody(CamelModel):
    """`POST /me/requests/documents`: varios documentos con el mismo propósito y formato."""

    items: list[DocumentItem] = Field(min_length=1, max_length=len(DOCUMENT_TYPES))
    purpose: text(3, 120)
    format: Literal["digital", "impreso"]

    @field_validator("items")
    @classmethod
    def _unique(cls, items: list[DocumentItem]) -> list[DocumentItem]:
        """Cada documento una sola vez (la cantidad va en `copies`)."""
        if len({i.type for i in items}) != len(items):
            raise ValueError("Cada documento se elige una sola vez; usa la cantidad para pedir más copias.")
        return items


class InquiryBody(CamelModel):
    """Solicitud varia o aclaración: opción del tipo y mensaje del alumno."""

    type: InquiryType
    option: str
    message: text(10, 1000)

    @field_validator("option")
    @classmethod
    def _option(cls, value: str, info: ValidationInfo) -> str:
        if value not in INQUIRY_OPTIONS.get(info.data.get("type"), {}):
            raise ValueError("Elige una opción de la lista.")
        return value


class AltaBody(CamelModel):
    type: Literal["alta-materia"]
    course_key: text(1)
    group_id: text(1)
    reason: text(10, 500)


class BajaBody(CamelModel):
    type: Literal["baja-materia"]
    group_id: text(1)
    reason: text(10, 500)


#: `RequestDetails`: unión discriminada por `type`.
REQUEST_DETAILS = TypeAdapter(Annotated[DocumentBody | InquiryBody | AltaBody | BajaBody, Field(discriminator="type")])


def parse_request_details(body: dict) -> dict:
    """
    Valida un `RequestDetails` y lo devuelve en camelCase. Los errores de una
    unión traen el tipo como primer nivel de la ubicación (`constancia.purpose`):
    se quita para que la clave sea el campo del formulario.
    """
    try:
        model = REQUEST_DETAILS.validate_python(body)
    except ValidationError as exc:
        errors = [{**e, "loc": e["loc"][1:] if len(e["loc"]) > 1 else e["loc"]} for e in exc.errors()]
        raise ApiError(422, "Revisa los campos marcados.", validation_field_errors(errors)) from exc
    return model.model_dump()


# ============================================================ Perfil y tutor


class ContactBody(CamelModel):
    """`PUT /auth/contact`: correo alterno y teléfonos (vacío = sin dato)."""

    alt_email: text(0, 254) = ""
    home_phone: text(0, 15) = ""
    mobile_phone: text(0, 15) = ""

    @field_validator("alt_email")
    @classmethod
    def _email(cls, value: str) -> str:
        if value and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Escribe un correo válido, p. ej. nombre@gmail.com.")
        return value.lower()

    @field_validator("home_phone", "mobile_phone")
    @classmethod
    def _phone(cls, value: str) -> str:
        """Teléfono de 10 dígitos; se aceptan espacios y guiones al teclearlo."""
        digits = re.sub(r"[\s-]", "", value)
        if digits and not re.fullmatch(r"\d{10}", digits):
            raise ValueError("El teléfono debe tener 10 dígitos.")
        return digits


class PasswordBody(CamelModel):
    """`POST /auth/password`."""

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(max_length=128)

    @field_validator("new_password")
    @classmethod
    def _strength(cls, value: str) -> str:
        if len(value) < 8 or not re.search(r"[A-Za-zÁÉÍÓÚÑáéíóúñ]", value) or not re.search(r"\d", value):
            raise ValueError("Usa al menos 8 caracteres con letras y números.")
        return value


class TutorMessageBody(CamelModel):
    """`POST /me/tutor/messages`: el alumno escribe a su tutor (se registra como caso de tutorías)."""

    topic: text(1)
    title: text(5, 120)
    description: text(10, 2000)


# ============================================================ Profesor: clases


class SessionBody(CamelModel):
    """`ClassSession`: una sesión semanal."""

    day: int = Field(ge=1, le=6)
    start: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    room: text(3, 60)

    @model_validator(mode="after")
    def _hours(self):
        if to_minutes(self.start) >= to_minutes(self.end):
            raise ValueError("La hora de inicio debe ser anterior a la de término.")
        if to_minutes(self.start) < to_minutes("07:00") or to_minutes(self.end) > to_minutes("21:00"):
            raise ValueError("Las clases deben estar entre 07:00 y 21:00.")
        return self


class _ClassFields(CamelModel):
    color: Literal["blue", "emerald", "violet", "amber", "rose", "cyan"]
    description: text(0, 500) = ""
    sessions: list[SessionBody] = Field(min_length=1, max_length=4)
    student_codes: list[str] = []


class CreateClassBody(_ClassFields):
    """`POST /teaching/classes`."""

    course_key: text(1)
    section: str

    @field_validator("section")
    @classmethod
    def _section(cls, value: str) -> str:
        """Se normaliza a mayúsculas ('d09' → 'D09') antes de validar el formato."""
        value = value.strip().upper()
        if not re.fullmatch(r"D\d{2}", value):
            raise ValueError("La sección tiene el formato D01, D02…")
        return value


class UpdateClassBody(_ClassFields):
    """`PUT /teaching/classes/{classId}` (materia y sección no cambian)."""


class AnnouncementBody(CamelModel):
    """`POST /teaching/classes/{classId}/announcements`."""

    body: text(3, 2000)


# ============================================================ Profesor: actividades


class TaskBody(CamelModel):
    """Campos de una actividad (llegan en multipart y se validan con este modelo)."""

    class_ids: list[str] = []
    title: text(3, 120)
    description: text(0, 4000) = ""
    mode: Literal["online", "presencial"]
    category: Literal["Tarea", "Práctica", "Examen", "Proyecto", "Participación"]
    weight: int = Field(ge=0, le=100)
    due_at: AwareDatetime
    template_ids: list[str] = []
    keep_attachment_ids: list[str] = []
    announce: bool = False


class GradeRow(CamelModel):
    """Calificación de un alumno (`null` = sin calificar)."""

    student_code: str
    grade: int | None = None
    feedback: str = ""


class GradesBody(CamelModel):
    """`PUT …/tasks/{taskId}/grades`."""

    grades: list[GradeRow]


# ============================================================ Administrativo


class ResolveBody(CamelModel):
    """`POST /admin/requests/{id}/resolve` (motivo obligatorio al rechazar)."""

    decision: Literal["aprobada", "rechazada"]
    note: text(0, 500) = ""

    def check(self) -> None:
        if self.decision == "rechazada" and len(self.note) < 10:
            raise ApiError(422, "Revisa los campos marcados.",
                           {"note": ["Explica al alumno el motivo del rechazo (mínimo 10 caracteres)."]})


_Category = Literal["control-escolar", "coordinacion", "tutorias"]
_Priority = Literal["urgente", "alta", "media", "baja"]


class CreateCaseBody(CamelModel):
    """`POST /admin/cases`."""

    category: _Category
    topic: text(1)
    title: text(5, 120)
    description: text(10, 2000)
    student_code: str | None = None
    reported_by: text(3, 120)
    channel: Literal["ventanilla", "correo", "profesor", "tutor", "deteccion"]
    priority: _Priority
    assignee_code: str | None = None
    due_at: AwareDatetime | None = None


class UpdateCaseBody(CamelModel):
    """`PATCH /admin/cases/{id}`."""

    status: Literal["abierto", "en-seguimiento", "resuelto"]
    priority: _Priority
    assignee_code: str | None = None
    due_at: AwareDatetime | None = None
    resolution: text(0, 1000) = ""

    def check(self) -> None:
        if self.status == "resuelto" and len(self.resolution) < 10:
            raise ApiError(422, "Revisa los campos marcados.",
                           {"resolution": ["Describe cómo se resolvió el caso (mínimo 10 caracteres)."]})


class NoteBody(CamelModel):
    """`POST /admin/cases/{id}/notes`."""

    body: text(3, 1000)


def validate(model: type[CamelModel], value: dict) -> CamelModel:
    """Valida un diccionario (p. ej. campos de un multipart) con el formato único de errores."""
    try:
        return model.model_validate(value)
    except ValidationError as exc:
        raise ApiError(422, "Revisa los campos marcados.", validation_field_errors(list(exc.errors()))) from exc

