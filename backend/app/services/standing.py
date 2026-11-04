"""
Situación escolar: artículos 33, 34 y 35 del Reglamento General de Evaluación
y Promoción de Alumnos de la UdeG, y las bajas que derivan de ellos.

El reglamento los plantea como etapas, y así se simulan (el proceso real es
interno; el cómo se opera aquí es una aproximación, no un procedimiento oficial):

    Activo → Artículo 33 (repite la materia) → Baja artículo 33
           → Artículo 34 (última oportunidad, dictamen) → Baja artículo 35
           → reincorporación excepcional del Consejo de Centro → Artículo 34

El alumno solicita; el administrativo aprueba desde la bandeja de trámites
(eso aplica el cambio) o cambia la situación directamente con un motivo.
"""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import iso, now
from app.core.deps import AuthUser
from app.core.errors import ApiError
from app.models import Request, StudentProfile, StudentStatusEvent
from app.models.adm import ARTICLE_TYPES
from app.services import offer, student
from app.services.academic import ARTICLE_RESULT, STATUS_TRANSITIONS, article_block
from app.services.data import Data, es_key


def _history(db: Session, code: str) -> list[dict]:
    """Cambios de situación del alumno, del más reciente al más antiguo."""
    events = db.scalars(
        select(StudentStatusEvent).where(StudentStatusEvent.student_code == code)
        .order_by(StudentStatusEvent.at.desc(), StudentStatusEvent.id.desc())
    )
    return [{
        "previousStatus": e.previous_status, "status": e.status, "at": iso(e.at),
        "by": e.by_label, "note": e.note, "requestId": e.request_id,
    } for e in events]


def _active_requests(db: Session, code: str) -> dict[str, str]:
    """Solicitudes por artículo que siguen abiertas: tipo → folio."""
    rows = db.execute(select(Request.type, Request.id).where(
        Request.student_code == code, Request.type.in_(ARTICLE_TYPES), Request.status.in_(("enviada", "en-revision")),
    ))
    return {kind: folio for kind, folio in rows}


def view(data: Data, code: str) -> dict:
    """`AcademicStanding`: situación del alumno, materias adeudadas y qué artículo puede pedir."""
    profile = data.db.get(StudentProfile, code)
    if profile is None:
        raise ApiError(404, "No hay expediente escolar para este alumno.")
    owed = student.failed_pending(data, code)
    active = _active_requests(data.db, code)
    return {
        "status": profile.status,
        "owed": owed,
        "articles": [{
            "type": kind,
            # Una solicitud abierta también impide pedir otra del mismo artículo.
            "block": "Ya tienes esta solicitud en proceso." if kind in active else article_block(kind, profile.status, bool(owed)),
            "activeRequestId": active.get(kind),
        } for kind in ARTICLE_TYPES],
        "history": _history(data.db, code),
    }


def apply(db: Session, code: str, status: str, user: AuthUser, note: str, request_id: str | None = None) -> None:
    """Cambia la situación del alumno, deja constancia y le avisa."""
    profile = db.get(StudentProfile, code)
    db.add(StudentStatusEvent(
        student_code=code, previous_status=profile.status, status=status, at=now(),
        by_code=user.code, by_label=user.name, note=note[:500], request_id=request_id,
    ))
    profile.status = status
    offer.notify(db, [code], "situacion", f"Tu situación escolar cambió a {status}", note, "/alumno/tramites/articulos")


def admin_list(data: Data) -> list[dict]:
    """`StandingRow[]`: alumnos con expediente que adeudan materias o no están activos; los no activos primero."""
    rows = []
    for profile in data.db.scalars(select(StudentProfile)):
        owed = student.failed_pending(data, profile.code)
        if profile.status == "Activo" and not owed:
            continue
        active = _active_requests(data.db, profile.code)
        rows.append({
            "code": profile.code,
            "name": data.name(profile.code),
            "status": profile.status,
            "owed": owed,
            "transitions": [t for t in STATUS_TRANSITIONS.get(profile.status, ()) if _transition_error(profile.status, t, bool(owed)) is None],
            "activeRequestId": next(iter(active.values()), None),
            "history": _history(data.db, profile.code),
        })
    return sorted(rows, key=lambda r: (r["status"] == "Activo", es_key(r["name"])))


def _transition_error(current: str, target: str, has_owed: bool) -> str | None:
    """Motivo por el que no se puede pasar de `current` a `target`; None si se puede."""
    if target not in STATUS_TRANSITIONS.get(current, ()):
        return f"No se puede pasar de {current} a {target}."
    if target == "Artículo 33" and not has_owed:
        return "El alumno no adeuda materias."
    if target == "Activo" and current in ("Artículo 33", "Artículo 34") and has_owed:
        return "El alumno todavía adeuda materias: registra primero su calificación."
    return None


def change_status(db: Session, user: AuthUser, code: str, status: str, note: str) -> dict:
    """`admin.changeStanding`: cambio directo de situación, con motivo y reglas de transición."""
    # Bloquea el expediente: dos administrativos no pueden aplicar cambios encontrados.
    profile = db.scalar(select(StudentProfile).where(StudentProfile.code == code).with_for_update())
    if profile is None:
        raise ApiError(404, "El alumno no tiene expediente escolar.")
    data = Data(db)
    error = _transition_error(profile.status, status, bool(student.failed_pending(data, code)))
    if error:
        raise ApiError(400, error)
    apply(db, code, status, user, note)
    db.flush()
    return {"code": code, "status": status}


def approve_article(db: Session, user: AuthUser, request: Request, note: str) -> None:
    """
    Efecto de aprobar una solicitud por artículo: revalida con la situación de
    ahora, asigna el dictamen (34 y 35, los resuelve el Consejo de Centro) y
    cambia la situación del alumno.
    """
    code = request.student_code
    profile = db.scalar(select(StudentProfile).where(StudentProfile.code == code).with_for_update())
    block = article_block(request.type, profile.status, bool(student.failed_pending(Data(db), code)))
    if block:
        raise ApiError(400, f"Ya no se puede aprobar: {block} Rechaza la solicitud.")
    if request.type != "articulo-33":
        # shortcut: el dictamen se deriva del folio; con un Consejo real, se captura el número que emite.
        request.article_details.dictamen = f"CONS-CUCEI/CE/{int(request.id[-5:]):03d}/{request.id[3:7]}"
    apply(db, code, ARTICLE_RESULT[request.type], user, note or f"Se aprobó tu solicitud {request.id}.", request.id)
