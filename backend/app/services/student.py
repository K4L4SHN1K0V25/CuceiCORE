"""
Portal del alumno: vistas de lectura y acciones (entregas, trámites y tutor).

Es el equivalente de `frontend/src/services/student.ts` y
`frontend/src/lib/actions/student.ts`: mismas vistas, mismas reglas y
mismos mensajes. Todo se resuelve con el código del token; lo que no le
pertenece al alumno responde 404 (no se revela que exista).
"""
from __future__ import annotations

import hashlib
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import storage
from app.core.clock import iso, local_year, now
from app.core.deps import AuthUser
from app.core.errors import ApiError
from app.models import (
    Case,
    CaseEvent,
    CaseTopic,
    File,
    Request,
    RequestArticleDetails,
    RequestCredentialDetails,
    RequestDocumentDetails,
    RequestEnrollmentDetails,
    RequestEvent,
    RequestInquiryDetails,
    RequestType,
    StudentProfile,
    Submission,
    SubmissionFile,
    TuitionOrder,
    User,
)
from app.models.adm import ARTICLE_TYPES, CERTIFIED_COPY_TYPES, DOCUMENT_TYPES, INQUIRY_TYPES
from app.services.academic import (
    approved_credits,
    article_block,
    average,
    class_grade_summary,
    curriculum_statuses,
    is_actionable,
    is_passing,
    sessions_overlap,
    student_task_status,
)
from app.services.data import Data, next_folio, to_int_id

#: Límites de una entrega o del material de una actividad (frontend: config/lms.ts).
MAX_FILES = 5
MAX_BYTES = 5 * 1024 * 1024


# ============================================================ Aula virtual


def _task_views(data: Data, group: dict, subs: dict[str, dict]) -> list[dict]:
    """`StudentTaskView[]` de un grupo, por fecha límite."""
    course = data.course(group["courseKey"])
    current = now()
    views = []
    for task in data.tasks([group["id"]]):
        sub = subs.get(task["id"])
        view = {"task": task, "group": group, "course": course, "status": student_task_status(task, sub, current)}
        if sub is not None:
            view["submission"] = sub
        views.append(view)
    return views


def _subs_by_task(data: Data, code: str, groups: list[dict]) -> dict[str, dict]:
    """Entregas del alumno en sus grupos, por id de tarea."""
    task_ids = [t["id"] for t in data.tasks([g["id"] for g in groups])]
    return {s["taskId"]: s for s in data.submissions(task_ids, code)}


def _class_view(data: Data, group: dict, subs: dict[str, dict]) -> tuple[dict, list[dict]]:
    """`StudentClassView` y las vistas de sus tareas."""
    views = _task_views(data, group, subs)
    view = {
        "group": group,
        "course": data.course(group["courseKey"]),
        "grades": class_grade_summary([v["task"] for v in views], subs),
        "actionableCount": sum(1 for v in views if is_actionable(v["status"])),
    }
    next_task = next((v for v in views if v["status"] == "pendiente"), None)
    if next_task is not None:
        view["nextTask"] = next_task
    return view, views


def classes(data: Data, code: str) -> list[dict]:
    """`student.classes`: clases del aula (invitación aceptada) con su resumen."""
    groups = data.student_classes(code)
    subs = _subs_by_task(data, code, groups)
    return [_class_view(data, g, subs)[0] for g in groups]


def _own_group(data: Data, code: str, class_id: str) -> dict:
    """Grupo del alumno o 404."""
    group = next((g for g in data.student_classes(code) if g["id"] == class_id), None)
    if group is None:
        raise ApiError(404, "La clase no existe o no estás inscrito en ella.")
    return group


def class_detail(data: Data, code: str, class_id: str) -> dict:
    """`student.class`: resumen, tareas, avisos y tamaño del grupo."""
    group = _own_group(data, code, class_id)
    subs = _subs_by_task(data, code, [group])
    view, tasks = _class_view(data, group, subs)
    return {**view, "tasks": tasks, "announcements": data.announcements(class_id), "studentCount": len(group["studentCodes"])}


def task_detail(data: Data, code: str, class_id: str, task_id: str) -> dict:
    """`student.task`: una tarea con su entrega y estado."""
    group = _own_group(data, code, class_id)
    view = next((v for v in _task_views(data, group, _subs_by_task(data, code, [group])) if v["task"]["id"] == task_id), None)
    if view is None:
        raise ApiError(404, "La tarea no existe o no pertenece a tus clases.")
    return view


def tasks(data: Data, code: str) -> list[dict]:
    """`student.tasks`: tareas de todas sus clases por fecha límite."""
    groups = data.student_classes(code)
    subs = _subs_by_task(data, code, groups)
    views = [v for g in groups for v in _task_views(data, g, subs)]
    return sorted(views, key=lambda v: v["task"]["dueAt"])


def schedule(data: Data, groups: list[dict]) -> list[dict]:
    """`ScheduleEntry[]` de unos grupos, por día y hora (también lo usa el profesor)."""
    entries = [{"session": s, "group": g, "course": data.course(g["courseKey"])} for g in groups for s in g["sessions"]]
    return sorted(entries, key=lambda e: (e["session"]["day"], e["session"]["start"]))


def semester_average(class_views: list[dict]) -> float | None:
    """Media de los promedios actuales de las clases con alguna calificación."""
    return average([c["grades"]["currentAverage"] for c in class_views if c["grades"]["currentAverage"] is not None])


# ============================================================ Kardex y malla


def kardex_view(data: Data, code: str) -> dict:
    """`student.kardex`: kardex agrupado por calendario con sus estadísticas (`KardexView`)."""
    kardex = data.kardex(code)
    approved = {e["courseKey"] for e in kardex if is_passing(e["grade"])}
    attempted = {e["courseKey"] for e in kardex}
    calendars = []
    for calendar in sorted({e["calendar"] for e in kardex}):
        rows = [
            {"entry": e, "course": data.course(e["courseKey"]), "passed": is_passing(e["grade"])}
            for e in kardex if e["calendar"] == calendar
        ]
        calendars.append({"calendar": calendar, "rows": rows, "average": average([r["entry"]["grade"] for r in rows])})
    return {
        "calendars": calendars,
        "generalAverage": average([e["grade"] for e in kardex]),
        "approvedCredits": approved_credits(kardex, data.curriculum),
        "requiredCredits": data.total_credits,
        "approvedCount": len(approved),
        "pendingFailedCount": len(attempted - approved),
    }


def curriculum_view(data: Data, code: str) -> list[dict]:
    """`student.curriculum`: malla por semestre con el estado de cada materia."""
    kardex = data.kardex(code)
    enrolled = {g["courseKey"] for g in data.student_groups(code)}
    statuses = curriculum_statuses(data.curriculum, kardex, enrolled)
    semesters: dict[int, list[dict]] = {}
    for course in data.curriculum:
        grades = [e["grade"] for e in kardex if e["courseKey"] == course["key"]]
        item = {"course": course, "status": statuses[course["key"]]}
        if grades:
            item["bestGrade"] = max(grades)
        semesters.setdefault(course["semester"], []).append(item)
    return [{"semester": s, "courses": semesters[s]} for s in sorted(semesters)]


# ============================================================ Altas y bajas


def failed_pending(data: Data, code: str) -> list[dict]:
    """Materias del kardex sin ninguna calificación aprobatoria: [{key, name}], sin repetir."""
    rows = [r for c in kardex_view(data, code)["calendars"] for r in c["rows"]]
    approved = {r["course"]["key"] for r in rows if r["passed"]}
    return list({r["course"]["key"]: {"key": r["course"]["key"], "name": r["course"]["name"]}
                 for r in rows if r["course"]["key"] not in approved}.values())


def alta_options(data: Data, code: str) -> list[dict]:
    """
    `student.altaOptions`: materias disponibles o reprobadas con sus grupos
    ofertados, lugares restantes y si chocan con el horario actual.
    """
    groups = data.student_groups(code)
    statuses = curriculum_statuses(data.curriculum, data.kardex(code), {g["courseKey"] for g in groups})
    my_sessions = [s for g in groups for s in g["sessions"]]
    offering = data.offering()
    options = []
    for course in data.curriculum:
        if statuses[course["key"]] not in ("disponible", "reprobada"):
            continue
        offered = [
            {**g, "conflict": any(sessions_overlap(s, m) for s in g["sessions"] for m in my_sessions)}
            for g in offering if g["courseKey"] == course["key"]
        ]
        options.append({"course": course, "groups": offered})
    return options


def baja_options(data: Data, code: str) -> list[dict]:
    """`student.bajaOptions`: grupos inscritos."""
    return [{"group": g, "course": data.course(g["courseKey"])} for g in data.student_groups(code)]


# ============================================================ Entregas


def submit(db: Session, user: AuthUser, class_id: str, task_id: str, comment: str, uploads: list[tuple[str, str, bytes]]) -> dict:
    """
    `student.submit`: entrega una tarea en línea. `uploads` = (nombre, tipo
    MIME, contenido) de cada archivo. Reglas en el mismo orden que el frontend.
    """
    data = Data(db)
    view = task_detail(data, user.code, class_id, task_id)
    if view["task"]["mode"] != "online":
        raise ApiError(400, "Esta actividad es presencial y no requiere entrega.")
    submission = view.get("submission")
    if submission and "grade" in submission:
        raise ApiError(400, "La tarea ya fue calificada.")
    if submission and "submittedAt" in submission:
        raise ApiError(409, "Ya entregaste esta tarea. Anula la entrega para modificarla.")
    check_files(uploads, required=True)

    numeric_id = int(task_id)
    db.add(Submission(task_id=numeric_id, student_code=user.code, comment=comment.strip()[:500] or None, submitted_at=now()))
    db.flush()
    for name, mime, content in uploads:
        stored = store_file(db, kind="entrega", owner=user.code, nrc=class_id, name=name, mime=mime, content=content,
                            key_prefix=f"entregas/{class_id}/{numeric_id}/{user.code}")
        db.add(SubmissionFile(task_id=numeric_id, student_code=user.code, file_id=stored.id))
    db.flush()
    return Data.submission_json(db.get(Submission, (numeric_id, user.code)))


def unsubmit(db: Session, user: AuthUser, class_id: str, task_id: str) -> None:
    """`student.unsubmit`: anula una entrega sin calificar y libera sus archivos."""
    view = task_detail(Data(db), user.code, class_id, task_id)
    submission = view.get("submission")
    if not submission or "submittedAt" not in submission:
        raise ApiError(400, "No hay una entrega que anular.")
    if "grade" in submission:
        raise ApiError(400, "No puedes anular una entrega ya calificada.")
    row = db.get(Submission, (int(task_id), user.code))
    files = list(row.files)
    db.delete(row)  # borra también las filas de lms.submission_files (CASCADE)
    db.flush()
    delete_files(db, files)


def check_files(uploads: list[tuple[str, str, bytes]], required: bool) -> None:
    """Límites de archivos de una entrega o del material: 1-5 archivos y 5 MB en total."""
    if required and not uploads:
        raise ApiError(422, "Revisa los campos marcados.", {"files": ["Adjunta al menos un archivo."]})
    if len(uploads) > MAX_FILES:
        raise ApiError(422, "Revisa los campos marcados.", {"files": [f"Puedes adjuntar como máximo {MAX_FILES} archivos."]})
    if sum(len(content) for _, _, content in uploads) > MAX_BYTES:
        raise ApiError(422, "Revisa los campos marcados.", {"files": ["El tamaño total de los archivos no puede superar 5 MB."]})


def store_file(db: Session, *, kind: str, owner: str, nrc: str | None, name: str, mime: str, content: bytes, key_prefix: str) -> File:
    """
    Guarda el contenido en el almacenamiento y registra sus metadatos en
    `lms.files`. La clave lleva un UUID: nunca depende del nombre del usuario.
    shortcut: si la transacción se revierte después, el contenido queda
    huérfano en disco (inofensivo); un barrido periódico lo limpiaría.
    """
    file_id = uuid.uuid4()
    key = f"{key_prefix}/{file_id}"
    storage.save(key, content)
    row = File(
        id=file_id, name=(name or "archivo")[:255], size_bytes=len(content),
        mime_type=(mime or "application/octet-stream")[:100], storage_key=key,
        sha256=hashlib.sha256(content).digest(), kind=kind, owner_code=owner, nrc=nrc,
    )
    db.add(row)
    db.flush()
    return row


def delete_files(db: Session, files: list[File]) -> None:
    """Borra metadatos y contenido de archivos que ya no usa nadie (nunca plantillas)."""
    for f in files:
        if f.kind == "plantilla":
            continue
        storage.delete(f.storage_key)
        db.delete(f)
    db.flush()


# ============================================================ Trámites

#: Archivos de la credencial: campo del formulario → (etiqueta, tipos MIME aceptados).
CREDENTIAL_FILES = {
    "photo": ("Fotografía", ("image/jpeg", "image/png")),
    "signature": ("Firma", ("image/jpeg", "image/png")),
    "idCard": ("Identificación", ("image/jpeg", "image/png", "application/pdf")),
}
#: Tamaño máximo de cada archivo de la credencial.
MAX_CREDENTIAL_BYTES = 2 * 1024 * 1024


def requests(data: Data, code: str) -> list[dict]:
    """`student.requests`: solicitudes del alumno, las más recientes primero."""
    return [Data.request_json(r) for r in data.requests(Request.student_code == code)]


def own_request(data: Data, code: str, request_id: str, lock: bool = False) -> Request:
    """Solicitud del alumno o 404 (bloqueada para escritura si `lock`)."""
    if lock:
        data.db.execute(select(Request.id).where(Request.id == request_id).with_for_update())
    found = data.requests(Request.id == request_id, Request.student_code == code)
    if not found:
        raise ApiError(404, "La solicitud no existe.")
    return found[0]


def _lock_student(db: Session, code: str) -> None:
    """Bloquea al alumno: dos envíos simultáneos no pueden crear duplicados."""
    db.execute(select(User.code).where(User.code == code).with_for_update())


def _has_active(db: Session, code: str, kind: str) -> bool:
    """¿El alumno ya tiene una solicitud de ese tipo esperando resolución?"""
    return db.scalar(select(Request.id).where(
        Request.student_code == code, Request.type == kind, Request.status.in_(("enviada", "en-revision")),
    ).limit(1)) is not None


def _new_request(db: Session, user: AuthUser, kind: str) -> Request:
    """Solicitud "enviada" con folio nuevo y su primer evento (falta agregar el detalle)."""
    if not db.get(RequestType, kind).is_enabled:
        raise ApiError(400, "Este trámite no está disponible por ahora.")
    created_at = now()
    request = Request(id=next_folio(db, "TR", local_year(), 5), student_code=user.code, type=kind, status="enviada", created_at=created_at)
    request.events.append(RequestEvent(status="enviada", at=created_at, by_code=user.code, by_label=user.name))
    return request


def _save(db: Session, request: Request) -> dict:
    """Guarda la solicitud y la devuelve como `StudentRequest`."""
    db.add(request)
    db.flush()
    return Data.request_json(request)


def create_request(db: Session, user: AuthUser, details: dict) -> dict:
    """
    `student.createRequest` (un documento, una aclaración, un alta o una baja).
    Además del formato (validado por el esquema):
      - Alta: materia disponible o reprobada, grupo con cupo y sin traslape.
      - Baja: el alumno está inscrito en el grupo (se completa `courseKey`).
      - Sin solicitudes activas duplicadas del mismo tipo y grupo (altas y
        bajas) o del mismo tipo (aclaraciones). Los documentos se pueden
        pedir las veces que se quiera, como en SIATCE.
    """
    data = Data(db)
    _lock_student(db, user.code)
    kind = details["type"]
    if kind == "alta-materia":
        option = next((o for o in alta_options(data, user.code) if o["course"]["key"] == details["courseKey"]), None)
        group = next((g for g in option["groups"] if g["id"] == details["groupId"]), None) if option else None
        if group is None:
            raise ApiError(400, "La materia o el grupo elegido no está disponible para ti.")
        if group["seats"] == 0:
            raise ApiError(400, "Revisa los campos marcados.", {"groupId": ["El grupo no tiene cupo."]})
        if group["conflict"]:
            raise ApiError(400, "Revisa los campos marcados.", {"groupId": ["El grupo se traslapa con tu horario actual."]})
    elif kind == "baja-materia":
        option = next((o for o in baja_options(data, user.code) if o["group"]["id"] == details["groupId"]), None)
        if option is None:
            raise ApiError(400, "Revisa los campos marcados.", {"groupId": ["No estás inscrito en ese grupo."]})
        details["courseKey"] = option["course"]["key"]

    if kind in ("alta-materia", "baja-materia"):
        duplicate = db.scalar(
            select(Request.id)
            .join(RequestEnrollmentDetails, RequestEnrollmentDetails.request_id == Request.id)
            .where(
                Request.student_code == user.code, Request.type == kind,
                RequestEnrollmentDetails.nrc == details["groupId"],
                Request.status.in_(("enviada", "en-revision")),
            )
        )
        if duplicate:
            raise ApiError(409, "Ya tienes una solicitud activa para ese grupo.")
    elif kind in (*INQUIRY_TYPES, *ARTICLE_TYPES) and _has_active(db, user.code, kind):
        raise ApiError(409, "Ya tienes una solicitud activa de este tipo. Espera su respuesta antes de enviar otra.")

    owed = failed_pending(data, user.code) if kind in ARTICLE_TYPES else []
    if kind in ARTICLE_TYPES:
        block = article_block(kind, db.get(StudentProfile, user.code).status, bool(owed))
        if block:
            raise ApiError(400, block)
    elif kind == "condonacion" and db.scalar(select(TuitionOrder.id).where(
        TuitionOrder.student_code == user.code, TuitionOrder.calendar == data.calendar,
        TuitionOrder.status.in_(("pendiente", "por-conciliar")),
    )) is None:
        raise ApiError(400, "No tienes una colegiatura por pagar en este calendario.")

    request = _new_request(db, user, kind)
    if kind in DOCUMENT_TYPES:
        request.document_details = RequestDocumentDetails(purpose=details["purpose"], copies=details["copies"], format=details["format"])
    elif kind in INQUIRY_TYPES:
        request.inquiry_details = RequestInquiryDetails(option=details["option"], message=details["message"])
    elif kind in ARTICLE_TYPES:
        request.article_details = RequestArticleDetails(courses=owed, message=details["message"])
    else:
        request.enrollment_details = RequestEnrollmentDetails(
            course_key=details["courseKey"], nrc=details["groupId"], reason=details["reason"],
        )
    return _save(db, request)


def create_documents(db: Session, user: AuthUser, body: dict) -> list[dict]:
    """
    `student.createDocuments`: el "carrito" de SIATCE. Crea una solicitud por
    documento elegido (cada una con su folio, costo y referencia de pago), con
    el mismo propósito y formato. Las copias certificadas siempre son impresas.
    """
    _lock_student(db, user.code)
    created = []
    for item in body["items"]:
        request = _new_request(db, user, item["type"])
        fmt = "impreso" if item["type"] in CERTIFIED_COPY_TYPES else body["format"]
        request.document_details = RequestDocumentDetails(purpose=body["purpose"], copies=item["copies"], format=fmt)
        created.append(_save(db, request))
    return created


def create_credential(db: Session, user: AuthUser, uploads: dict[str, tuple[str, str, bytes]]) -> dict:
    """
    `student.createCredential`: foto, firma e identificación (un archivo
    cada una, imagen JPG o PNG; la identificación también en PDF; 2 MB
    máximo). Solo una solicitud de credencial activa a la vez.
    """
    errors: dict[str, list[str]] = {}
    for field, (label, mimes) in CREDENTIAL_FILES.items():
        upload = uploads.get(field)
        if upload is None:
            errors[field] = [f"Adjunta tu {label.lower()}."]
        elif upload[1] not in mimes:
            errors[field] = ["Formato no permitido: usa JPG o PNG" + (" o PDF." if "application/pdf" in mimes else ".")]
        elif len(upload[2]) > MAX_CREDENTIAL_BYTES:
            errors[field] = ["El archivo no puede superar 2 MB."]
    if errors:
        raise ApiError(422, "Revisa los campos marcados.", errors)
    _lock_student(db, user.code)
    if _has_active(db, user.code, "credencial"):
        raise ApiError(409, "Ya tienes una solicitud de credencial en proceso.")

    request = _new_request(db, user, "credencial")
    stored = {
        field: store_file(db, kind="credencial", owner=user.code, nrc=None, name=name, mime=mime, content=content,
                          key_prefix=f"credenciales/{user.code}")
        for field, (name, mime, content) in ((f, uploads[f]) for f in CREDENTIAL_FILES)
    }
    request.credential_details = RequestCredentialDetails(
        photo_file_id=stored["photo"].id, signature_file_id=stored["signature"].id, id_card_file_id=stored["idCard"].id,
    )
    return _save(db, request)


def cancel_request(db: Session, user: AuthUser, request_id: str) -> dict:
    """`student.cancelRequest`: solo mientras sigue "enviada"."""
    request = own_request(Data(db), user.code, request_id, lock=True)
    if request.status != "enviada":
        raise ApiError(400, "Solo puedes cancelar solicitudes que aún no están en revisión.")
    request.status = "cancelada"
    request.events.append(RequestEvent(status="cancelada", at=now(), by_code=user.code, by_label=user.name))
    db.flush()
    return Data.request_json(request)


# ============================================================ Tutor


def tutor(data: Data, code: str) -> dict:
    """
    `student.tutor`: tutor asignado, temas de tutoría y los mensajes que el
    alumno le ha enviado (casos de tutorías abiertos desde el portal), con las
    notas de seguimiento como respuestas.
    """
    profile = data.db.get(StudentProfile, code)
    tutor_code = profile.tutor_code if profile else None
    cases = sorted(data.cases(Case.student_code == code, Case.channel == "alumno"), key=lambda c: (c.created_at, c.id), reverse=True)
    return {
        "tutor": {"code": tutor_code, "name": data.name(tutor_code), "email": data.email(tutor_code)} if tutor_code else None,
        "topics": data.topics("tutorias"),
        "messages": [
            {
                "id": c.id, "topic": c.topic.name, "title": c.title, "description": c.description,
                "status": c.status, "createdAt": iso(c.created_at), "resolution": c.resolution,
                "replies": [
                    {"at": iso(e.at), "by": data.name(e.by_code), "text": e.text}
                    for e in sorted(c.log, key=lambda e: (e.at, e.id)) if e.kind == "nota"
                ],
            }
            for c in cases
        ],
    }


def send_tutor_message(db: Session, user: AuthUser, body: dict) -> dict:
    """
    `student.sendTutorMessage`: registra un caso de tutorías (canal "alumno")
    que atiende el personal en Problemáticas. Si el tutor también es
    administrativo, el caso se le asigna directamente.
    """
    data = Data(db)
    topic = db.scalar(select(CaseTopic).where(CaseTopic.category == "tutorias", CaseTopic.name == body["topic"], CaseTopic.is_enabled))
    if topic is None:
        raise ApiError(422, "Revisa los campos marcados.", {"topic": ["Elige un tema de la lista."]})
    profile = db.get(StudentProfile, user.code)
    assignee = profile.tutor_code if profile and data.staff_name(profile.tutor_code) else None

    current = now()
    case = Case(
        id=next_folio(db, "CS", local_year(), 4), title=body["title"], topic_id=topic.id, priority="media",
        status="abierto", student_code=user.code, reported_by=user.name, channel="alumno",
        description=body["description"], assignee_code=assignee, created_by=user.code, created_at=current,
    )
    case.log.append(CaseEvent(kind="creacion", at=current, by_code=user.code, text="Mensaje enviado por el alumno desde el portal."))
    if assignee:
        case.log.append(CaseEvent(kind="asignacion", at=current, by_code=user.code, text=f"Asignado a su tutor, {data.name(assignee)}."))
    db.add(case)
    db.flush()
    return {"id": case.id}
