"""
Portal administrativo: solicitudes de trámites, expediente del alumno,
detección temprana, casos de problemáticas y actividad reciente.

Equivale a `frontend/src/services/admin.ts` y
`frontend/src/lib/actions/admin.ts`. El administrativo ve TODO (sin filtro
por área). Los cálculos académicos reutilizan los del alumno.
"""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.clock import business_days_between, format_date, local_year, now, parse_iso
from app.core.errors import ApiError
from app.core.deps import AuthUser
from app.models import Case, CaseEvent, CaseTopic, ClassGroup, Enrollment, KardexEntry, Request, RequestEvent, RequestType
from app.models.adm import CERTIFIED_COPY_TYPES, INQUIRY_OPTIONS, REQUEST_TYPES
from app.services import documents, offer, standing, student, tuition
from app.services.academic import average, class_grade_summary, is_passing, student_task_status
from app.services.data import Data, matches, next_folio

#: Etiquetas de estado de solicitud (frontend: REQUEST_STATUS).
REQUEST_STATUS = documents.REQUEST_STATUS
#: Categorías cuya aprobación necesita una respuesta escrita para el alumno.
ANSWER_REQUIRED = ("aclaracion", "articulo", "credencial")
#: Prioridades: etiqueta y peso de orden (frontend: CASE_PRIORITY).
CASE_PRIORITY = {"urgente": ("Urgente", 4), "alta": ("Alta", 3), "media": ("Media", 2), "baja": ("Baja", 1)}
#: Etiquetas de estado de caso (frontend: CASE_STATUS).
CASE_STATUS = {"abierto": "Abierto", "en-seguimiento": "En seguimiento", "resuelto": "Resuelto"}
#: Etiquetas de la bitácora (frontend: CASE_EVENT_LABELS).
CASE_EVENT_LABELS = {
    "creacion": "Caso registrado", "nota": "Nota de seguimiento", "estado": "Cambio de estado",
    "prioridad": "Cambio de prioridad", "asignacion": "Asignación", "compromiso": "Fecha compromiso",
}
#: Actividades faltantes a partir de las cuales se genera una alerta.
MISSING_THRESHOLD = 2


def is_active(request: dict) -> bool:
    """¿La solicitud espera resolución?"""
    return request["status"] in ("enviada", "en-revision")


# ============================================================ Solicitudes


class RequestViews:
    """Arma `AdminRequestView` con el catálogo de trámites cargado una sola vez."""

    def __init__(self, data: Data) -> None:
        self.data = data
        self.types = {t.type: t for t in data.db.scalars(select(RequestType))}

    def summary(self, details: dict) -> str:
        """Resumen de una línea según la categoría del trámite."""
        if "copies" in details:
            return f"{details['copies']} {'copia' if details['copies'] == 1 else 'copias'} · {details['purpose']}"
        if "option" in details:
            return INQUIRY_OPTIONS[details["type"]][details["option"]]
        if "photoFileId" in details:
            return "Foto, firma e identificación"
        if "courses" in details:
            return ", ".join(c["name"] for c in details["courses"]) or "Sin materias registradas"
        return f"{self.data.course(details['courseKey'])['name']} · NRC {details['groupId']}"

    def view(self, request: dict, current: datetime) -> dict:
        """`AdminRequestView`: plazo en días hábiles hasta hoy o hasta su cierre."""
        info = self.types[request["details"]["type"]]
        active = is_active(request)
        closed_at = None if active else request["history"][-1]["at"]
        days = business_days_between(parse_iso(request["createdAt"]), parse_iso(closed_at) if closed_at else current)
        return {
            "request": request,
            "studentName": self.data.name(request["studentCode"]),
            "typeTitle": info.title,
            "category": info.category,
            "summary": self.summary(request["details"]),
            "area": info.area.name,
            "isActive": active,
            "businessDays": days,
            "processingDays": info.processing_days,
            "overdue": active and days > info.processing_days,
            "closedAt": closed_at,
        }

    def all(self, *conditions) -> list[dict]:
        """Vistas de las solicitudes, las más recientes primero."""
        current = now()
        return [self.view(Data.request_json(r), current) for r in self.data.requests(*conditions)]


def requests(data: Data, status: str | None, kind: str | None, q: str | None, student_code: str | None,
             category: str | None = None) -> list[dict]:
    """`admin.requests` con filtros opcionales; `q` busca en folio, nombre y código sin acentos."""
    conditions = []
    if status:
        conditions.append(Request.status == status)
    if kind:
        conditions.append(Request.type == kind)
    if category:
        conditions.append(Request.type.in_(select(RequestType.type).where(RequestType.category == category)))
    if student_code:
        conditions.append(Request.student_code == student_code)
    views = RequestViews(data).all(*conditions)
    return [v for v in views if matches(q, v["request"]["id"], v["studentName"], v["request"]["studentCode"])]


def request_detail(data: Data, request_id: str) -> dict:
    """`admin.request`: vista + validación del alta o baja contra la situación actual."""
    found = RequestViews(data).all(Request.id == request_id)
    if not found:
        raise ApiError(404, "La solicitud no existe.")
    return {**found[0], "enrollmentCheck": enrollment_check(data, found[0]["request"])}


def request_stats(data: Data) -> list[dict]:
    """
    `admin.requestStats`: conteos por tipo y días promedio de resolución. Solo
    los tipos con alguna solicitud (el catálogo tiene 17 y casi todos estarían en cero).
    """
    views = RequestViews(data)
    all_views = views.all()
    stats = []
    for kind in REQUEST_TYPES:
        of_type = [v for v in all_views if v["request"]["details"]["type"] == kind]
        if not of_type:
            continue
        resolved = [v for v in of_type if v["request"]["status"] in ("aprobada", "rechazada")]
        stats.append({
            "type": kind,
            "title": views.types[kind].title,
            "active": sum(1 for v in of_type if v["isActive"]),
            "approved": sum(1 for v in of_type if v["request"]["status"] == "aprobada"),
            "rejected": sum(1 for v in of_type if v["request"]["status"] == "rechazada"),
            "averageDays": average([v["businessDays"] for v in resolved]),
        })
    return stats


def enrollment_check(data: Data, request: dict) -> dict | None:
    """
    `EnrollmentCheck`: revalida un alta o una baja con la situación actual
    (cupo, traslapes, inscripción). None para los demás trámites.
    """
    details, code = request["details"], request["studentCode"]
    if details["type"] == "alta-materia":
        offered = next((g for g in data.offering(details["courseKey"]) if g["id"] == details["groupId"]), None)
        option = next((o for o in student.alta_options(data, code) if o["course"]["key"] == details["courseKey"]), None)
        group = next((g for g in option["groups"] if g["id"] == details["groupId"]), None) if option else None
        seats = offered["seats"] if offered else 0
        checks = [
            {"label": "El grupo sigue en la oferta del calendario", "ok": offered is not None},
            {"label": "La materia no está aprobada ni inscrita y cumple prerrequisitos", "ok": group is not None},
            {"label": "El grupo tiene lugares disponibles", "ok": seats > 0},
            {"label": "No se traslapa con el horario actual del alumno", "ok": group is not None and not group["conflict"]},
        ]
        return {
            "kind": "alta", "course": data.course(details["courseKey"]),
            "section": offered["section"] if offered else "—", "groupId": details["groupId"],
            "professorName": offered["professorName"] if offered else "—",
            "sessions": offered["sessions"] if offered else [], "seatsLeft": seats,
            "checks": checks, "canApply": all(c["ok"] for c in checks),
        }
    if details["type"] == "baja-materia":
        group = data.group(details["groupId"])
        checks = [
            {"label": "El grupo existe en el calendario en curso", "ok": group is not None},
            {"label": "El alumno sigue inscrito en el grupo", "ok": group is not None and code in group["studentCodes"]},
        ]
        return {
            "kind": "baja", "course": data.course(details["courseKey"]),
            "section": group["section"] if group else "—", "groupId": details["groupId"],
            "professorName": group["professorName"] if group else "—",
            "sessions": group["sessions"] if group else [], "seatsLeft": None,
            "checks": checks, "canApply": all(c["ok"] for c in checks),
        }
    return None


def _active_request(db: Session, request_id: str) -> Request:
    """Solicitud bloqueada para escritura; 404 si no existe y 409 si ya terminó."""
    db.execute(select(Request.id).where(Request.id == request_id).with_for_update())
    found = Data(db).requests(Request.id == request_id)
    if not found:
        raise ApiError(404, "La solicitud no existe.")
    if found[0].status not in ("enviada", "en-revision"):
        raise ApiError(409, "La solicitud ya fue resuelta o cancelada.")
    return found[0]


def take(db: Session, user: AuthUser, request_id: str) -> dict:
    """`admin.takeRequest`: de "enviada" a "en revisión"."""
    request = _active_request(db, request_id)
    if request.status != "enviada":
        raise ApiError(409, "La solicitud ya está en revisión.")
    request.status = "en-revision"
    request.events.append(RequestEvent(status="en-revision", at=now(), by_code=user.code, by_label=user.name))
    db.flush()
    return Data.request_json(request)


def _apply_enrollment(db: Session, request: Request) -> None:
    """Aplica un alta (inscribe o reactiva) o una baja (status 'baja'; las entregas se conservan)."""
    nrc, code = request.enrollment_details.nrc, request.student_code
    row = db.get(Enrollment, (nrc, code))
    current = now()
    if request.type == "alta-materia":
        if row is None:
            db.add(Enrollment(nrc=nrc, student_code=code, status="inscrito", source="alta", enrolled_at=current, request_id=request.id))
        else:
            row.status, row.dropped_at, row.source, row.enrolled_at, row.request_id = "inscrito", None, "alta", current, request.id
            row.lms_joined_at = None
        group = db.get(ClassGroup, nrc)
        if group.lms_opened_at is not None:
            # El aula ya existe: el alumno recibe la invitación para unirse.
            data = Data(db)
            offer.notify_invitation(db, data, [code], group.course_key, data.name(group.professor_code))
    elif row is not None:
        row.status, row.dropped_at, row.request_id = "baja", current, request.id


def resolve(db: Session, user: AuthUser, request_id: str, decision: str, note: str) -> dict:
    """
    `admin.resolveRequest`. En la misma transacción:
      - Si estaba "enviada", registra antes la revisión (el alumno ve el ciclo completo).
      - Alta o baja aprobada: revalida con el grupo bloqueado y aplica el movimiento.
      - Constancia o kardex aprobado: genera y guarda el PDF oficial (las
        copias certificadas no: se entregan impresas en ventanilla).
      - Artículo aprobado: cambia la situación del alumno; condonación: condona su orden.
    Aclaraciones, artículos y credenciales se aprueban con una respuesta escrita.
    """
    request = _active_request(db, request_id)
    data = Data(db)
    if decision == "aprobada" and len(note) < 10 and db.get(RequestType, request.type).category in ANSWER_REQUIRED:
        raise ApiError(422, "Revisa los campos marcados.", {"note": ["Escribe la respuesta para el alumno (mínimo 10 caracteres)."]})
    if decision == "aprobada" and request.enrollment_details is not None:
        # Bloquea el grupo: dos altas simultáneas no pueden ocupar el último lugar.
        db.execute(select(ClassGroup.nrc).where(ClassGroup.nrc == request.enrollment_details.nrc).with_for_update())
        check = enrollment_check(data, Data.request_json(request))
        if check and not check["canApply"]:
            failed = next(c for c in check["checks"] if not c["ok"])
            raise ApiError(400, f"No se puede aplicar el movimiento: {failed['label'].lower()} no se cumple. Rechaza la solicitud.")
        _apply_enrollment(db, request)
    if decision == "aprobada" and request.article_details is not None:
        standing.approve_article(db, user, request, note)
    if decision == "aprobada" and request.type == "condonacion":
        tuition.waive_current(db, user, request.student_code, data.calendar, note)

    current = now()
    if request.status == "enviada":
        request.events.append(RequestEvent(status="en-revision", at=current, by_code=user.code, by_label=user.name))
    request.status = decision
    request.events.append(RequestEvent(status=decision, at=current, by_code=user.code, by_label=user.name, note=note or None))
    db.flush()
    # Un trámite rechazado deja de cobrarse en la colegiatura.
    tuition.sync(db, request.student_code)

    if decision == "aprobada" and request.document_details is not None and request.type not in CERTIFIED_COPY_TYPES:
        as_json = Data.request_json(request)
        _, lines = documents.document_lines(Data(db), as_json, data.name(request.student_code), current)
        pdf = student.store_file(db, kind="documento", owner=request.student_code, nrc=None,
                                 name=f"{request.id}.pdf", mime="application/pdf", content=documents.render_pdf(lines),
                                 key_prefix=f"documentos/{request.student_code}")
        request.document_file_id = pdf.id
        db.flush()
    return Data.request_json(request)


# ============================================================ Expediente y detección temprana


def snapshot(data: Data, code: str) -> dict:
    """`admin.studentSnapshot`: resumen académico de un alumno (404 si no es alumno)."""
    if not any(s["code"] == code for s in data.directory):
        raise ApiError(404, "El alumno no existe.")
    kardex = student.kardex_view(data, code)
    class_views = student.classes(data, code)
    return {
        "code": code,
        "name": data.name(code),
        "email": data.email(code),
        "profile": data.profile(code),
        "generalAverage": kardex["generalAverage"],
        "semesterAverage": student.semester_average(class_views),
        "approvedCredits": kardex["approvedCredits"],
        "requiredCredits": kardex["requiredCredits"],
        "enrolledCount": len(class_views),
        "failedPending": [c["name"] for c in student.failed_pending(data, code)],
    }


def risk_alerts(data: Data) -> list[dict]:
    """
    `admin.riskAlerts`: promedio < 60 en alguna clase, ≥ 2 actividades
    faltantes o reprobadas sin acreditar. Primero los que no tienen caso
    activo y los que acumulan más motivos. Carga todo por lotes: con las vistas
    de cada alumno serían miles de consultas y la pantalla no llegaría a abrir.
    """
    open_cases = {}
    for c in data.cases(Case.status != "resuelto", Case.student_code.is_not(None)):
        open_cases.setdefault(c.student_code, c.id)

    groups = {g["id"]: g for g in data.groups(ClassGroup.lms_opened_at.is_not(None))}
    tasks_by_group: dict[str, list[dict]] = {}
    for task in data.tasks(list(groups)):
        tasks_by_group.setdefault(task["classId"], []).append(task)
    task_ids = [t["id"] for tasks in tasks_by_group.values() for t in tasks]
    subs: dict[str, dict[str, dict]] = {}
    for sub in data.submissions(task_ids):
        subs.setdefault(sub["studentCode"], {})[sub["taskId"]] = sub
    classes: dict[str, list[str]] = {}
    for code, nrc in data.db.execute(
        select(Enrollment.student_code, Enrollment.nrc)
        .where(Enrollment.status == "inscrito", Enrollment.lms_joined_at.is_not(None), Enrollment.nrc.in_(list(groups)))
        .order_by(Enrollment.nrc)
    ):
        classes.setdefault(code, []).append(nrc)
    kardex: dict[str, list[KardexEntry]] = {}
    for k in data.db.scalars(select(KardexEntry).order_by(KardexEntry.calendar, KardexEntry.id)):
        kardex.setdefault(k.student_code, []).append(k)

    current = now()
    alerts = []
    for s in data.directory:
        reasons = []
        mine = subs.get(s["code"], {})
        missing = 0
        for nrc in classes.get(s["code"], []):
            tasks = tasks_by_group.get(nrc, [])
            avg = class_grade_summary(tasks, mine)["currentAverage"]
            if avg is not None and avg < 60:
                reasons.append(f"Promedio de {avg:.1f} en {data.course(groups[nrc]['courseKey'])['name']}")
            missing += sum(1 for t in tasks if student_task_status(t, mine.get(t["id"]), current) == "faltante")
        if missing >= MISSING_THRESHOLD:
            reasons.append(f"{missing} actividades faltantes en el calendario")
        entries = kardex.get(s["code"], [])
        approved = {k.course_key for k in entries if is_passing(k.grade)}
        failed = dict.fromkeys(data.course(k.course_key)["name"] for k in entries if k.course_key not in approved)
        reasons += [f"Reprobada sin acreditar: {name}" for name in failed]
        if reasons:
            alerts.append({"studentCode": s["code"], "studentName": s["name"], "reasons": reasons, "openCaseId": open_cases.get(s["code"])})
    return sorted(alerts, key=lambda a: (a["openCaseId"] is not None, -len(a["reasons"])))


# ============================================================ Casos


def case_view(data: Data, case: Case, current: datetime) -> dict:
    """`AdminCaseView`."""
    return {
        "case": data.case_json(case),
        "studentName": data.name(case.student_code) if case.student_code else None,
        "assigneeName": data.staff_name(case.assignee_code),
        "overdue": case.status != "resuelto" and case.due_at is not None and case.due_at < current,
    }


def cases(data: Data, status: str | None, category: str | None, assignee: str | None, student_code: str | None, q: str | None) -> list[dict]:
    """`admin.cases` en orden de atención: activos → prioridad → última actividad."""
    conditions = []
    if status:
        conditions.append(Case.status == status)
    if category:
        conditions.append(Case.topic_id.in_(select(CaseTopic.id).where(CaseTopic.category == category)))
    if assignee:
        conditions.append(Case.assignee_code == assignee)
    if student_code:
        conditions.append(Case.student_code == student_code)
    rows = sorted(
        data.cases(*conditions),
        key=lambda c: (c.status == "resuelto", -CASE_PRIORITY[c.priority][1], -c.updated_at.timestamp()),
    )
    current = now()
    views = [case_view(data, c, current) for c in rows]
    return [v for v in views if matches(q, v["case"]["id"], v["case"]["title"], v["studentName"] or "", v["case"]["studentCode"] or "")]


def _case(db: Session, case_id: str, lock: bool = False) -> Case:
    """Caso por folio o 404 (bloqueado para escritura si `lock`)."""
    if lock:
        db.execute(select(Case.id).where(Case.id == case_id).with_for_update())
    found = Data(db).cases(Case.id == case_id)
    if not found:
        raise ApiError(404, "El caso no existe.")
    return found[0]


def case_detail(data: Data, case_id: str) -> dict:
    """`admin.case`."""
    return case_view(data, _case(data.db, case_id), now())


def _check_people(data: Data, student_code: str | None, assignee: str | None) -> None:
    """Alumno del directorio y responsable del personal (o vacíos)."""
    errors = {}
    if student_code and not any(s["code"] == student_code for s in data.directory):
        errors["studentCode"] = ["Alumno inválido."]
    if assignee and data.staff_name(assignee) is None:
        errors["assigneeCode"] = ["Responsable inválido."]
    if errors:
        raise ApiError(422, "Revisa los campos marcados.", errors)


def create_case(db: Session, user: AuthUser, body: dict) -> dict:
    """`admin.createCase`: folio CS-AAAA-NNNN, estado abierto y bitácora inicial."""
    data = Data(db)
    topic = db.scalar(select(CaseTopic).where(CaseTopic.category == body["category"], CaseTopic.name == body["topic"], CaseTopic.is_enabled))
    if topic is None:
        raise ApiError(422, "Revisa los campos marcados.", {"topic": ["El tema no corresponde al área."]})
    _check_people(data, body["studentCode"], body["assigneeCode"])

    current = now()
    case = Case(
        id=next_folio(db, "CS", local_year(), 4), title=body["title"], topic_id=topic.id, priority=body["priority"],
        status="abierto", student_code=body["studentCode"], reported_by=body["reportedBy"], channel=body["channel"],
        description=body["description"], assignee_code=body["assigneeCode"], created_by=user.code,
        created_at=current, due_at=body["dueAt"],
    )
    case.log.append(CaseEvent(kind="creacion", at=current, by_code=user.code, text="Caso registrado."))
    if body["assigneeCode"]:
        case.log.append(CaseEvent(kind="asignacion", at=current, by_code=user.code, text=f"Asignado a {data.staff_name(body['assigneeCode'])}."))
    db.add(case)
    db.flush()
    db.refresh(case)
    return data.case_json(case)


def update_case(db: Session, user: AuthUser, case_id: str, body: dict) -> dict:
    """`admin.updateCase`: un registro de bitácora por cada campo que cambió."""
    data = Data(db)
    target = _case(db, case_id, lock=True)
    _check_people(data, None, body["assigneeCode"])
    current = now()
    events: list[tuple[str, str]] = []

    if body["priority"] != target.priority:
        events.append(("prioridad", f"{CASE_PRIORITY[target.priority][0]} → {CASE_PRIORITY[body['priority']][0]}."))
        target.priority = body["priority"]
    if body["assigneeCode"] != target.assignee_code:
        events.append(("asignacion", f"Asignado a {data.staff_name(body['assigneeCode'])}." if body["assigneeCode"] else "Se quitó el responsable."))
        target.assignee_code = body["assigneeCode"]
    if body["dueAt"] != target.due_at:
        events.append(("compromiso", f"Fecha compromiso: {format_date(body['dueAt'])}." if body["dueAt"] else "Se quitó la fecha compromiso."))
        target.due_at = body["dueAt"]
    if body["status"] != target.status:
        change = f"{CASE_STATUS[target.status]} → {CASE_STATUS[body['status']]}"
        events.append(("estado", f"{change}. Solución: {body['resolution']}" if body["status"] == "resuelto" else f"{change}."))
        target.status = body["status"]
        target.resolution = body["resolution"] if body["status"] == "resuelto" else None
    elif body["status"] == "resuelto" and body["resolution"] != target.resolution:
        # Caso ya resuelto al que solo se le corrige la descripción de la solución.
        events.append(("nota", f"Solución actualizada: {body['resolution']}"))
        target.resolution = body["resolution"]

    for kind, text_ in events:
        target.log.append(CaseEvent(kind=kind, at=current, by_code=user.code, text=text_))
    db.flush()
    db.refresh(target)
    return {"case": data.case_json(target), "changes": len(events)}


def add_note(db: Session, user: AuthUser, case_id: str, body: str) -> dict:
    """`admin.addCaseNote`: si el caso estaba abierto pasa a "en seguimiento"."""
    target = _case(db, case_id, lock=True)
    if target.status == "resuelto":
        raise ApiError(400, "El caso está resuelto. Reábrelo para agregar notas.")
    current = now()
    target.log.append(CaseEvent(kind="nota", at=current, by_code=user.code, text=body))
    if target.status == "abierto":
        target.status = "en-seguimiento"
        target.log.append(CaseEvent(kind="estado", at=current, by_code=user.code, text="Abierto → En seguimiento."))
    else:
        # UPDATE sin cambios: solo para que el trigger renueve updated_at (última actividad).
        db.execute(Case.__table__.update().where(Case.id == case_id).values(reported_by=Case.reported_by))
    db.flush()
    db.refresh(target)
    return Data(db).case_json(target)


# ============================================================ Actividad reciente


def activity(data: Data, limit: int) -> list[dict]:
    """`admin.activity`: últimos movimientos de solicitudes y casos."""
    types = {t.type: t.title for t in data.db.scalars(select(RequestType))}
    items = []
    for r in data.requests():
        for e in Data.request_json(r)["history"]:
            items.append({"at": e["at"], "by": e["by"], "text": f"{types[r.type]} {r.id}: {REQUEST_STATUS[e['status']].lower()}",
                          "href": f"/admin/solicitudes/{r.id}"})
    for c in data.cases():
        for e in data.case_json(c)["log"]:
            items.append({"at": e["at"], "by": e["by"], "text": f"{CASE_EVENT_LABELS[e['kind']]} en {c.id}",
                          "href": f"/admin/problematicas/{c.id}"})
    return sorted(items, key=lambda i: i["at"], reverse=True)[:limit]
