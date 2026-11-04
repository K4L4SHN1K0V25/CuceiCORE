"""
Catálogos, directorio y archivos (docs/PropuestaBACKEND.md §6.2 y §6.3).

  GET /catalog/calendar/current   calendario en curso con sus fechas
  GET /catalog/curriculum         malla con créditos requeridos
  GET /catalog/offering           grupos ofertados con lugares restantes
  GET /catalog/templates          plantillas institucionales
  GET /catalog/request-types      trámites con costo, plazo y área
  GET /catalog/case-topics        temas de casos por área (admin)
  GET /public/news                noticias del inicio de sesión (sin sesión)
  GET /catalog/staff              personal administrativo (admin)
  GET /students                   directorio de alumnos (profesor y admin)
  GET /files/{fileId}             descarga con control de acceso
"""
import uuid
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core import storage
from app.core.deps import DB, Admin, AuthUser, CurrentUser
from app.core.errors import ApiError
from app.models import Calendar, ClassGroup, Enrollment, File, RequestType
from app.models.adm import CASE_CATEGORIES
from app.services import news
from app.services.data import Data, file_json, matches

router = APIRouter(tags=["catálogos"])


@router.get("/catalog/calendar/current")
def calendar(_: CurrentUser, db: DB):
    """`{ calendar, startsOn, endsOn }`, p. ej. `{ "calendar": "2026B", "startsOn": "2026-08-17", ... }`."""
    current = db.scalar(select(Calendar).where(Calendar.is_current))
    return {"calendar": current.code, "startsOn": current.starts_on.isoformat(), "endsOn": current.ends_on.isoformat()}


@router.get("/catalog/curriculum")
def curriculum(_: CurrentUser, db: DB):
    """`{ courses: Course[], totalRequiredCredits }`."""
    data = Data(db)
    return {"courses": data.curriculum, "totalRequiredCredits": data.total_credits}


@router.get("/catalog/offering")
def offering(_: CurrentUser, db: DB, courseKey: str | None = None):
    """`OfferedGroup[]`; `seats` = lugares restantes."""
    return Data(db).offering(courseKey)


@router.get("/catalog/templates")
def templates(_: CurrentUser, db: DB):
    """`FileAttachment[]` de las plantillas institucionales."""
    return [file_json(f) for f in db.scalars(select(File).where(File.kind == "plantilla").order_by(File.name))]


@router.get("/catalog/request-types")
def request_types(_: CurrentUser, db: DB):
    """`RequestTypeInfo[]`: título, costo, plazo y área de cada trámite, tal como están en la base."""
    rows = db.scalars(select(RequestType).options(selectinload(RequestType.area)))
    return [{
        "type": t.type, "category": t.category, "title": t.title, "description": t.description, "cost": float(t.cost),
        "processingDays": t.processing_days, "area": t.area.name, "isEnabled": t.is_enabled,
    } for t in rows]


@router.get("/catalog/case-topics")
def case_topics(_: Admin, db: DB):
    """`{ categoría: tema[] }`: temas habilitados de cada área."""
    data = Data(db)
    return {category: data.topics(category) for category in CASE_CATEGORIES}


@router.get("/public/news")
def public_news(db: DB):
    """`NewsItem[]` publicadas. Sin sesión: el carrusel se ve antes de entrar."""
    return news.published(db)


@router.get("/catalog/staff")
def staff(_: Admin, db: DB):
    """`StaffMember[]`: usuarios con rol administrativo."""
    return Data(db).staff


def _teacher_or_admin(user: CurrentUser) -> AuthUser:
    """El directorio de alumnos es para profesores y administrativos."""
    if not {"profesor", "admin"} & set(user.roles):
        raise ApiError(403, "No tienes permiso para realizar esta acción.")
    return user


@router.get("/students")
def students(_: Annotated[AuthUser, Depends(_teacher_or_admin)], db: DB, q: str | None = None):
    """`StudentSummary[]` ordenado por nombre; `q` filtra por nombre o código sin acentos."""
    return [s for s in Data(db).directory if matches(q, s["name"], s["code"])]


def _can_download(db: DB, f: File, user: AuthUser) -> bool:
    """
    Reglas de descarga (404 si no se cumplen, para no revelar que existe):
      - plantilla: cualquiera con sesión.
      - documento y credencial: el alumno dueño y el personal administrativo.
      - material: quien lo subió, el profesor del grupo y los alumnos inscritos.
      - entrega: quien la subió y el profesor del grupo.
    """
    if f.kind == "plantilla" or f.owner_code == user.code:
        return True
    if f.kind in ("documento", "credencial"):
        return "admin" in user.roles
    group = db.get(ClassGroup, f.nrc) if f.nrc else None
    if group is None:
        return False
    if group.professor_code == user.code:
        return True
    if f.kind != "material":
        return False
    enrollment = db.get(Enrollment, (f.nrc, user.code))
    return enrollment is not None and enrollment.status == "inscrito"


def file_response(f: File, content: bytes) -> Response:
    """Respuesta de descarga privada con el nombre original (acentos incluidos)."""
    media = f"{f.mime_type}; charset=utf-8" if f.mime_type.startswith("text/") else f.mime_type
    return Response(content, media_type=media, headers={
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(f.name)}",
        "Cache-Control": "private, no-store",
    })


@router.get("/files/{file_id}")
def download(file_id: str, user: CurrentUser, db: DB):
    """Binario del archivo; 404 si no existe, no hay permiso o no tiene contenido guardado."""
    try:
        f = db.get(File, uuid.UUID(file_id))
    except ValueError:
        f = None
    content = storage.read(f.storage_key) if f is not None and _can_download(db, f, user) else None
    if content is None:
        raise ApiError(404, "Archivo no encontrado.")
    return file_response(f, content)
