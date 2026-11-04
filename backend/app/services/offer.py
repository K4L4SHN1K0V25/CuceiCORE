"""
Oferta académica y registro de materias (Fase 10):

  1. El administrativo crea los grupos desde la malla (materia, sección,
     cupo, profesor y horario), uno o varios a la vez.
  2. El profesor acepta cada grupo o propone otro horario; el administrativo
     acepta o rechaza la propuesta.
  3. El administrativo programa periodos de registro con los lugares que
     libera cada uno, y el sistema genera los turnos: por promedio general y,
     sin promedio (primer semestre), por rifa.
  4. El alumno agenda en su turno: solo se valida cupo, que no choque su
     horario, un grupo por materia y que no la haya aprobado.
  5. Cerrado el registro, el profesor crea el tablón y sus alumnos reciben la
     invitación; el grupo aparece en sus clases al aceptarla.

Todo trabaja sobre el calendario en curso (`Data.calendar`).
shortcut: la oferta se arma en el calendario en curso; para planear el
siguiente habría que elegir el calendario en cada vista.
"""
from __future__ import annotations

import secrets
from datetime import datetime, time, timedelta

from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from app.core.clock import iso, local_date, now
from app.core.deps import AuthUser
from app.core.errors import ApiError
from app.models import (
    TuitionOrder,
    Announcement,
    ClassGroup,
    ClassSession,
    Enrollment,
    GroupProposal,
    KardexEntry,
    Mail,
    Notification,
    RegistrationTurn,
    RegistrationWindow,
    StudentProfile,
    Task,
    User,
    UserRole,
    WindowRelease,
)
from app.services.academic import ACTIVE_STATUSES, approved_course_keys, approved_credits, average, sessions_overlap
from app.services.data import Data, es_key

#: Mensaje general de los errores por campo.
CHECK_FIELDS = "Revisa los campos marcados."


# ============================================================ Avisos


def notify(db: Session, codes: list[str], kind: str, title: str, body: str, href: str) -> None:
    """Deja a cada persona (sin repetir códigos) un aviso y su copia como correo del sistema."""
    current = now()
    for code in dict.fromkeys(codes):
        db.add(Notification(user_code=code, kind=kind, title=title[:120], body=body[:300], href=href, created_at=current))
        db.add(Mail(recipient_code=code, subject=title[:120], body=body, created_at=current))


def _admin_codes(db: Session) -> list[str]:
    """Administrativos con acceso (reciben las propuestas de horario)."""
    return list(db.scalars(
        select(User.code).join(UserRole, UserRole.user_code == User.code)
        .where(UserRole.role == "admin", User.is_active, User.password_hash.is_not(None))
    ))


def notifications(db: Session, code: str) -> dict:
    """`NotificationsView`: los 30 avisos más recientes, cuántos faltan por leer y los correos sin leer."""
    rows = db.scalars(
        select(Notification).where(Notification.user_code == code)
        .order_by(Notification.created_at.desc(), Notification.id.desc()).limit(30)
    )
    unread = db.scalar(select(func.count()).where(Notification.user_code == code, Notification.read_at.is_(None)))
    return {
        "unread": unread,
        "mailUnread": db.scalar(select(func.count()).where(Mail.recipient_code == code, Mail.read_at.is_(None))),
        "items": [
            {"id": str(n.id), "kind": n.kind, "title": n.title, "body": n.body, "href": n.href,
             "createdAt": iso(n.created_at), "read": n.read_at is not None}
            for n in rows
        ],
    }


def mark_read(db: Session, code: str) -> None:
    """Marca como leídos todos los avisos de la persona."""
    for n in db.scalars(select(Notification).where(Notification.user_code == code, Notification.read_at.is_(None))):
        n.read_at = now()


# ============================================================ Horarios


def _clock(value: str) -> time:
    """'13:00' → time(13, 0)."""
    hours, minutes = value.split(":")
    return time(int(hours), int(minutes))


def _set_sessions(db: Session, nrc: str, sessions: list[dict]) -> None:
    """Reemplaza las sesiones semanales del grupo."""
    db.execute(delete(ClassSession).where(ClassSession.nrc == nrc))
    for s in sessions:
        db.add(ClassSession(nrc=nrc, weekday=s["day"], start_time=_clock(s["start"]), end_time=_clock(s["end"]), room=s["room"]))


def _room_key(room: str) -> str:
    """Aula comparable: sin acentos, mayúsculas ni espacios de más."""
    return " ".join(es_key(room).split())


def _session_conflict(sessions: list[dict], professor: str, others: list[dict]) -> str | None:
    """
    Motivo por el que unas sesiones no se pueden usar, o None:
      - dos sesiones del mismo grupo se traslapan;
      - chocan con otro grupo del mismo profesor;
      - otro grupo usa la misma aula a la misma hora.
    `others` = grupos con los que se compara: {label, professor, sessions}.
    """
    for i, a in enumerate(sessions):
        if any(sessions_overlap(a, b) for b in sessions[i + 1:]):
            return "Dos sesiones del grupo se traslapan."
    for other in others:
        for s in sessions:
            for o in other["sessions"]:
                if not sessions_overlap(s, o):
                    continue
                if other["professor"] == professor:
                    return f"El profesor ya tiene {other['label']} a esa hora."
                if _room_key(s["room"]) == _room_key(o["room"]):
                    return f"El aula {s['room']} está ocupada por {other['label']}."
    return None


def _calendar_groups(db: Session, data: Data, exclude: set[str] = frozenset()) -> list[dict]:
    """Grupos del calendario para comparar horarios: {label, professor, sessions}."""
    rows = {g.nrc: g.professor_code for g in db.scalars(select(ClassGroup).where(ClassGroup.calendar == data.calendar))}
    return [
        {"label": f"{g['courseKey']} {g['section']} (NRC {g['id']})", "professor": rows[g["id"]], "sessions": g["sessions"]}
        for g in data.groups() if g["id"] not in exclude
    ]


def _lock_offer(db: Session) -> None:
    """Serializa los cambios de la oferta (choques de aula y profesor entre peticiones simultáneas)."""
    db.execute(text("SELECT pg_advisory_xact_lock(hashtext('acad.offer'))"))


# ============================================================ Administrativo: oferta


def professors(db: Session) -> list[dict]:
    """`ProfessorOption[]`: profesores por nombre; los que no tienen cuenta aceptan su grupo en automático."""
    rows = db.scalars(
        select(User).join(UserRole, UserRole.user_code == User.code).where(UserRole.role == "profesor", User.is_active)
    )
    found = [{"code": u.code, "name": u.name, "hasAccount": u.password_hash is not None} for u in rows]
    return sorted(found, key=lambda p: es_key(p["name"]))


def _proposal_json(p: GroupProposal | None) -> dict | None:
    """`GroupProposal` del frontend, o None."""
    if p is None:
        return None
    return {
        "id": str(p.id), "sessions": p.sessions, "note": p.note, "status": p.status, "response": p.response,
        "createdAt": iso(p.created_at), "resolvedAt": iso(p.resolved_at),
    }


def _latest_proposals(db: Session, nrcs: list[str]) -> dict[str, GroupProposal]:
    """Última propuesta de cada grupo."""
    latest: dict[str, GroupProposal] = {}
    for p in db.scalars(select(GroupProposal).where(GroupProposal.nrc.in_(nrcs)).order_by(GroupProposal.created_at, GroupProposal.id)):
        latest[p.nrc] = p
    return latest


def _released(db: Session, data: Data, at: datetime | None) -> dict[str, int]:
    """
    Lugares liberados por grupo: suma de los periodos del calendario ya
    abiertos en `at` (con `at = None`, de todos los periodos programados).
    """
    query = (
        select(WindowRelease.nrc, func.sum(WindowRelease.seats))
        .join(RegistrationWindow, RegistrationWindow.id == WindowRelease.window_id)
        .where(RegistrationWindow.calendar == data.calendar)
        .group_by(WindowRelease.nrc)
    )
    if at is not None:
        query = query.where(RegistrationWindow.opens_at <= at)
    return {nrc: int(total) for nrc, total in db.execute(query)}


def admin_groups(db: Session, data: Data) -> list[dict]:
    """`AdminGroupView[]`: toda la oferta del calendario con su estado, por materia y sección."""
    groups = data.groups()
    rows = {g.nrc: g for g in db.scalars(select(ClassGroup).where(ClassGroup.calendar == data.calendar))}
    proposals = _latest_proposals(db, list(rows))
    released = _released(db, data, None)
    views = []
    for g in groups:
        row = rows[g["id"]]
        views.append({
            "group": g,
            "course": data.course(g["courseKey"]),
            "professor": {"code": row.professor_code, "name": g["professorName"]} if row.professor_code else None,
            "capacity": row.capacity,
            "enrolled": len(g["studentCodes"]),
            "released": min(row.capacity, released.get(g["id"], 0)),
            "assignmentStatus": row.assignment_status,
            "lmsOpen": row.lms_opened_at is not None,
            "proposal": _proposal_json(proposals.get(g["id"])),
        })
    return sorted(views, key=lambda v: (v["course"]["semester"], v["course"]["key"], v["group"]["section"]))


def _check_group(db: Session, data: Data, body: dict, key: str, others: list[dict], nrc: str | None = None) -> None:
    """Reglas de un grupo de la oferta; los errores van al campo `key` (p. ej. 'groups.2')."""
    def fail(message: str):
        raise ApiError(400, CHECK_FIELDS, {key: [message]})

    if body["courseKey"] not in data.courses:
        fail("Elige una materia de la malla.")
    if not any(p["code"] == body["professorCode"] for p in professors(db)):
        fail("Elige un profesor.")
    duplicate = db.scalar(select(ClassGroup.nrc).where(
        ClassGroup.course_key == body["courseKey"], ClassGroup.section == body["section"],
        ClassGroup.calendar == data.calendar, ClassGroup.nrc != (nrc or ""),
    ))
    if duplicate or any(o.get("courseKey") == body["courseKey"] and o.get("section") == body["section"] for o in others):
        fail(f"Ya existe {body['courseKey']} {body['section']} en el calendario.")
    reason = _session_conflict(body["sessions"], body["professorCode"], others)
    if reason:
        fail(reason)


def _new_status(db: Session, professor: str) -> str:
    """Un profesor sin cuenta no puede responder: su grupo queda aceptado."""
    return "pendiente" if db.get(User, professor).password_hash is not None else "aceptada"


def _notify_assignment(db: Session, data: Data, professor: str, course_key: str, section: str, changed: bool = False) -> None:
    """Aviso al profesor de un grupo nuevo o modificado."""
    course = data.course(course_key)
    title = f"{'Cambió tu grupo' if changed else 'Nuevo grupo asignado'}: {course['name']}"
    notify(db, [professor], "asignacion", title,
           f"Sección {section}. Revisa el horario y acéptalo o propón otro.", "/profesor/asignaciones")


def create_groups(db: Session, user: AuthUser, groups: list[dict]) -> list[dict]:
    """`admin.createGroups`: uno o varios grupos (todo o nada), con NRC de `acad.nrc_seq`."""
    data = Data(db)
    _lock_offer(db)
    others = _calendar_groups(db, data)
    created = []
    for i, body in enumerate(groups):
        _check_group(db, data, body, f"groups.{i}", others)
        # Los grupos ya revisados del mismo lote también cuentan para los choques.
        others.append({"label": f"el grupo {i + 1} de esta captura", "professor": body["professorCode"],
                       "sessions": body["sessions"], "courseKey": body["courseKey"], "section": body["section"]})
    for body in groups:
        nrc = str(db.scalar(text("SELECT nextval('acad.nrc_seq')")))
        db.add(ClassGroup(
            nrc=nrc, course_key=body["courseKey"], section=body["section"], calendar=data.calendar,
            # shortcut: carrera piloto fija; con más carreras vendría de la malla elegida.
            career_key="INCO", professor_code=body["professorCode"], capacity=body["capacity"], origin="oferta",
            assignment_status=_new_status(db, body["professorCode"]),
        ))
        db.flush()
        _set_sessions(db, nrc, body["sessions"])
        _notify_assignment(db, data, body["professorCode"], body["courseKey"], body["section"])
        created.append(nrc)
    db.flush()
    fresh = Data(db)
    return [fresh.group(nrc) for nrc in created]


def update_group(db: Session, user: AuthUser, nrc: str, body: dict) -> dict:
    """
    `admin.updateGroup`: sección, cupo, profesor y horario (la materia no
    cambia). Si cambian el profesor o el horario, el grupo vuelve a quedar
    pendiente de aceptar y se avisa al profesor.
    """
    data = Data(db)
    _lock_offer(db)
    group = db.get(ClassGroup, nrc)
    if group is None or group.calendar != data.calendar:
        raise ApiError(404, "El grupo no existe.")
    if body["courseKey"] != group.course_key:
        raise ApiError(400, CHECK_FIELDS, {"courseKey": ["La materia de un grupo no cambia; crea otro grupo."]})
    current = data.group(nrc)
    if body["capacity"] < len(current["studentCodes"]):
        raise ApiError(400, CHECK_FIELDS, {"capacity": [f"Ya hay {len(current['studentCodes'])} alumnos inscritos."]})
    _check_group(db, data, body, "group", _calendar_groups(db, data, {nrc}), nrc)

    ordered = sorted(({k: s[k] for k in ("day", "start", "end", "room")} for s in body["sessions"]), key=lambda s: (s["day"], s["start"]))
    sessions_changed = ordered != current["sessions"]
    professor_changed = body["professorCode"] != group.professor_code
    group.section, group.capacity, group.professor_code = body["section"], body["capacity"], body["professorCode"]
    if sessions_changed:
        _set_sessions(db, nrc, body["sessions"])
    if sessions_changed or professor_changed:
        group.assignment_status = _new_status(db, body["professorCode"])
        # Una propuesta pendiente ya no aplica al horario nuevo.
        db.execute(delete(GroupProposal).where(GroupProposal.nrc == nrc, GroupProposal.status == "pendiente"))
        _notify_assignment(db, data, body["professorCode"], group.course_key, group.section, changed=not professor_changed)
    db.flush()
    return Data(db).group(nrc)


def delete_group(db: Session, nrc: str) -> None:
    """`admin.deleteGroup`: solo un grupo sin alumnos (ni historial de inscripciones) y sin actividades."""
    data = Data(db)
    group = db.get(ClassGroup, nrc)
    if group is None or group.calendar != data.calendar:
        raise ApiError(404, "El grupo no existe.")
    if db.scalar(select(Enrollment.nrc).where(Enrollment.nrc == nrc).limit(1)) or db.scalar(select(Task.id).where(Task.nrc == nrc).limit(1)):
        raise ApiError(400, "El grupo ya tiene alumnos o actividades; no se puede borrar.")
    db.delete(group)


def resolve_proposal(db: Session, user: AuthUser, nrc: str, decision: str, response: str) -> dict:
    """
    `admin.resolveProposal`. Aceptada: el grupo toma el horario propuesto (si
    no choca) y queda aceptado. Rechazada: el grupo vuelve a "pendiente" con
    su horario original para que el profesor lo acepte o proponga otro.
    """
    data = Data(db)
    _lock_offer(db)
    proposal = db.scalar(select(GroupProposal).where(GroupProposal.nrc == nrc, GroupProposal.status == "pendiente"))
    if proposal is None:
        raise ApiError(404, "El grupo no tiene una propuesta pendiente.")
    group = db.get(ClassGroup, nrc)
    if decision == "aceptada":
        reason = _session_conflict(proposal.sessions, group.professor_code, _calendar_groups(db, data, {nrc}))
        if reason:
            raise ApiError(400, f"El horario propuesto ya no se puede usar: {reason} Recházala con el motivo.")
        _set_sessions(db, nrc, proposal.sessions)
    group.assignment_status = "aceptada" if decision == "aceptada" else "pendiente"
    proposal.status, proposal.response, proposal.resolved_at, proposal.resolved_by = decision, response, now(), user.code
    course = data.course(group.course_key)
    notify(db, [proposal.professor_code], "propuesta",
           f"Propuesta {'aceptada' if decision == 'aceptada' else 'rechazada'}: {course['name']} {group.section}",
           response or ("El grupo quedó con el horario que propusiste." if decision == "aceptada" else ""),
           "/profesor/asignaciones")
    db.flush()
    return _proposal_json(proposal)


# ============================================================ Administrativo: periodos y turnos


def _window_status(w: RegistrationWindow, at: datetime) -> str:
    """'programado' (aún no abre) · 'abierto' · 'cerrado'."""
    return "programado" if at < w.opens_at else "abierto" if at < w.closes_at else "cerrado"


def _windows(db: Session, data: Data) -> list[RegistrationWindow]:
    """Periodos del calendario en orden de apertura."""
    return list(db.scalars(
        select(RegistrationWindow).where(RegistrationWindow.calendar == data.calendar).order_by(RegistrationWindow.opens_at, RegistrationWindow.id)
    ))


def _window_json(data: Data, w: RegistrationWindow, at: datetime, groups: dict[str, dict]) -> dict:
    """`RegistrationWindowView`."""
    releases = []
    for r in sorted(w.releases, key=lambda r: r.nrc):
        g = groups.get(r.nrc)
        if g is not None:
            releases.append({"groupId": r.nrc, "courseKey": g["courseKey"], "courseName": data.course(g["courseKey"])["name"],
                             "section": g["section"], "seats": r.seats})
    return {"id": str(w.id), "label": w.label, "opensAt": iso(w.opens_at), "closesAt": iso(w.closes_at),
            "status": _window_status(w, at), "releases": releases}


def registration_admin(db: Session, data: Data) -> dict:
    """`AdminRegistrationView`: periodos con sus lugares y la lista de turnos."""
    at = now()
    groups = {g["id"]: g for g in data.groups()}
    turns = db.scalars(select(RegistrationTurn).where(RegistrationTurn.calendar == data.calendar).order_by(RegistrationTurn.position))
    semesters = dict(db.execute(select(StudentProfile.code, StudentProfile.current_semester)).all())
    return {
        "calendar": data.calendar,
        "windows": [_window_json(data, w, at, groups) for w in _windows(db, data)],
        "turns": [
            {"position": t.position, "student": {"code": t.student_code, "name": data.name(t.student_code)},
             "semester": semesters.get(t.student_code), "average": t.average, "byRaffle": t.average is None,
             "opensAt": iso(t.opens_at)}
            for t in turns
        ],
    }


def _check_releases(db: Session, data: Data, releases: list[dict], exclude_window: int | None) -> None:
    """Cada grupo es del calendario y la suma de lo liberado en todos los periodos no pasa de su cupo."""
    rows = {g.nrc: g for g in db.scalars(select(ClassGroup).where(ClassGroup.calendar == data.calendar))}
    others = select(WindowRelease.nrc, func.sum(WindowRelease.seats)).join(
        RegistrationWindow, RegistrationWindow.id == WindowRelease.window_id
    ).where(RegistrationWindow.calendar == data.calendar, RegistrationWindow.id != (exclude_window or 0)).group_by(WindowRelease.nrc)
    taken = {nrc: int(total) for nrc, total in db.execute(others)}
    seen = set()
    for r in releases:
        group = rows.get(r["groupId"])
        if group is None or r["groupId"] in seen:
            raise ApiError(400, CHECK_FIELDS, {"releases": [f"El NRC {r['groupId']} no existe o está repetido."]})
        seen.add(r["groupId"])
        if taken.get(r["groupId"], 0) + r["seats"] > group.capacity:
            free = group.capacity - taken.get(r["groupId"], 0)
            raise ApiError(400, CHECK_FIELDS, {"releases": [
                f"{group.course_key} {group.section}: solo quedan {max(0, free)} de {group.capacity} lugares por liberar."
            ]})


def save_window(db: Session, user: AuthUser, body: dict, window_id: str | None = None) -> dict:
    """`admin.createWindow` / `admin.updateWindow`. Un periodo ya cerrado no se edita."""
    data = Data(db)
    _lock_offer(db)
    at = now()
    if window_id is None:
        window = RegistrationWindow(calendar=data.calendar, created_by=user.code)
    else:
        window = _own_window(db, data, window_id)
        if _window_status(window, at) == "cerrado":
            raise ApiError(400, "El periodo ya cerró; crea uno nuevo.")
    _check_releases(db, data, body["releases"], window.id)
    window.label, window.opens_at, window.closes_at = body["label"], body["opensAt"], body["closesAt"]
    window.releases = [WindowRelease(nrc=r["groupId"], seats=r["seats"]) for r in body["releases"]]
    if window_id is None:
        db.add(window)
    db.flush()
    return _window_json(data, window, at, {g["id"]: g for g in data.groups()})


def _own_window(db: Session, data: Data, window_id: str) -> RegistrationWindow:
    """Periodo del calendario o 404."""
    window = db.get(RegistrationWindow, int(window_id)) if window_id.isdigit() and len(window_id) < 10 else None
    if window is None or window.calendar != data.calendar:
        raise ApiError(404, "El periodo no existe.")
    return window


def delete_window(db: Session, window_id: str) -> None:
    """`admin.deleteWindow`: solo un periodo que aún no abre."""
    data = Data(db)
    window = _own_window(db, data, window_id)
    if _window_status(window, now()) != "programado":
        raise ApiError(400, "El periodo ya abrió; ciérralo en lugar de borrarlo.")
    db.delete(window)


def close_window(db: Session, window_id: str) -> dict:
    """`admin.closeWindow`: cierra ahora un periodo abierto."""
    data = Data(db)
    window = _own_window(db, data, window_id)
    at = now()
    if _window_status(window, at) != "abierto":
        raise ApiError(400, "Solo se puede cerrar un periodo abierto.")
    window.closes_at = at
    db.flush()
    return _window_json(data, window, at, {g["id"]: g for g in data.groups()})


def rank_students(students: list[dict], raffles: dict[str, int]) -> list[dict]:
    """
    Orden de registro: primero quienes tienen promedio (mayor promedio, luego
    más créditos, luego código); después quienes no tienen promedio, en el
    orden de su número de rifa. `students` = {code, average, credits}.
    """
    with_average = sorted((s for s in students if s["average"] is not None),
                          key=lambda s: (-s["average"], -s["credits"], s["code"]))
    raffle = sorted((s for s in students if s["average"] is None), key=lambda s: (raffles[s["code"]], s["code"]))
    return with_average + raffle


def generate_turns(db: Session, user: AuthUser, starts_at: datetime, batch_size: int, interval: int, reshuffle: bool) -> dict:
    """
    `admin.generateTurns`: turnos de los alumnos activos del calendario. Lotes
    de `batch_size` alumnos, cada lote `interval` minutos después del anterior.
    La rifa de quien no tiene promedio se conserva al regenerar (salvo `reshuffle`).
    """
    data = Data(db)
    _lock_offer(db)
    codes = list(db.scalars(select(StudentProfile.code).where(StudentProfile.status.in_(ACTIVE_STATUSES))))
    previous = {t.student_code: t.raffle for t in db.scalars(select(RegistrationTurn).where(RegistrationTurn.calendar == data.calendar))}
    grades: dict[str, list[dict]] = {c: [] for c in codes}
    for k in db.scalars(select(KardexEntry).where(KardexEntry.student_code.in_(codes))):
        grades[k.student_code].append({"courseKey": k.course_key, "grade": k.grade})
    students = []
    raffles: dict[str, int] = {}
    for code in codes:
        avg = average([g["grade"] for g in grades[code]])
        students.append({"code": code, "average": round(avg, 2) if avg is not None else None,
                         "credits": approved_credits(grades[code], data.curriculum)})
        if avg is None:
            kept = previous.get(code)
            # La rifa usa un generador criptográfico: nadie puede predecir su número.
            raffles[code] = kept if kept is not None and not reshuffle else secrets.randbelow(1_000_000)

    db.execute(delete(RegistrationTurn).where(RegistrationTurn.calendar == data.calendar))
    for position, s in enumerate(rank_students(students, raffles)):
        opens_at = starts_at + timedelta(minutes=interval * (position // batch_size))
        db.add(RegistrationTurn(calendar=data.calendar, student_code=s["code"], position=position + 1,
                                average=s["average"], raffle=raffles.get(s["code"]), opens_at=opens_at))
        how = "asignado por rifa" if s["average"] is None else f"por tu promedio de {s['average']:.2f}"
        notify(db, [s["code"]], "turno", "Ya tienes turno de registro",
               f"Lugar {position + 1} de {len(students)}, {how}. Entra a Armar horario para agendar.", "/alumno/registro")
    db.flush()
    return registration_admin(db, data)


# ============================================================ Alumno: registro


def _turn(db: Session, data: Data, code: str) -> RegistrationTurn | None:
    return db.get(RegistrationTurn, (data.calendar, code))


def _registration_status(db: Session, data: Data, code: str, at: datetime) -> tuple[RegistrationWindow | None, str | None]:
    """
    Periodo que se muestra al alumno (el abierto; si no, el próximo; si no, el
    último) y el motivo por el que aún no puede agendar (None = puede).
    """
    windows = _windows(db, data)
    open_ = next((w for w in windows if _window_status(w, at) == "abierto"), None)
    upcoming = next((w for w in windows if _window_status(w, at) == "programado"), None)
    shown = open_ or upcoming or (windows[-1] if windows else None)
    turn = _turn(db, data, code)
    profile = db.get(StudentProfile, code)
    if profile is not None and profile.status not in ACTIVE_STATUSES:
        return shown, f"Tu situación escolar ({profile.status}) no te permite agendar materias."
    if db.scalar(select(TuitionOrder.id).where(
        TuitionOrder.student_code == code, TuitionOrder.calendar == data.calendar,
        TuitionOrder.status == "pendiente", TuitionOrder.due_on < local_date(at),
        # Deber solo un trámite no impide agendar.
        TuitionOrder.paid_amount + TuitionOrder.waived_amount < TuitionOrder.tuition_amount + TuitionOrder.hologram_amount,
    )) is not None:
        return shown, "Tu colegiatura está vencida: págala o pide una prórroga a Control Escolar para agendar."
    if open_ is None:
        return shown, "No hay un periodo de registro abierto." if shown is None or upcoming else "El periodo de registro ya cerró."
    if turn is None:
        return shown, "Aún no tienes turno de registro; Control Escolar lo publicará pronto."
    if at < turn.opens_at:
        return shown, "Tu turno todavía no empieza."
    return shown, None


def registration(db: Session, data: Data, code: str) -> dict:
    """
    `student.registration`: periodo, turno, si puede agendar y la oferta con
    los lugares liberados que quedan y los choques con su horario.
    """
    at = now()
    window, reason = _registration_status(db, data, code, at)
    turn = _turn(db, data, code)
    total = db.scalar(select(func.count()).where(RegistrationTurn.calendar == data.calendar))
    mine = data.student_groups(code)
    my_sessions = [s for g in mine for s in g["sessions"]]
    approved = approved_course_keys(data.kardex(code))
    taking = {g["courseKey"] for g in mine}
    released = _released(db, data, at)
    capacity = dict(db.execute(select(ClassGroup.nrc, ClassGroup.capacity).where(ClassGroup.calendar == data.calendar)).all())
    by_course: dict[str, list[dict]] = {}
    for g in data.groups(ClassGroup.nrc.in_(list(released))) if released else []:
        if g["courseKey"] in approved or g["courseKey"] in taking:
            continue
        seats = max(0, min(capacity[g["id"]], released[g["id"]]) - len(g["studentCodes"]))
        by_course.setdefault(g["courseKey"], []).append({
            "id": g["id"], "courseKey": g["courseKey"], "section": g["section"], "calendar": g["calendar"],
            "professorName": g["professorName"], "sessions": g["sessions"], "seats": seats,
            "conflict": any(sessions_overlap(s, m) for s in g["sessions"] for m in my_sessions),
        })
    offer = [{"course": c, "groups": by_course[c["key"]]} for c in data.curriculum if c["key"] in by_course]
    windows = _windows(db, data)
    registered = list(db.scalars(select(Enrollment.nrc).join(ClassGroup, ClassGroup.nrc == Enrollment.nrc).where(
        Enrollment.student_code == code, Enrollment.status == "inscrito", Enrollment.source == "inscripcion",
        ClassGroup.calendar == data.calendar, Enrollment.enrolled_at >= (windows[0].opens_at if windows else at),
    ))) if windows else []
    return {
        # Al alumno no le hace falta el detalle de lugares por grupo de cada periodo.
        "window": _window_json(data, window, at, {}) if window else None,
        "turn": {"position": turn.position, "total": total, "average": turn.average, "byRaffle": turn.average is None,
                 "opensAt": iso(turn.opens_at)} if turn else None,
        "canRegister": reason is None,
        "reason": reason,
        "offer": offer,
        # NRC que agendó en este periodo (los puede soltar mientras siga abierto).
        "registeredIds": registered,
    }


def register(db: Session, user: AuthUser, group_ids: list[str]) -> dict:
    """
    `student.register`: inscribe al alumno en los grupos (todo o nada). Reglas:
    periodo abierto y turno iniciado, lugares liberados, un grupo por materia,
    materia no aprobada ni cursándose y sin choques de horario.
    """
    data = Data(db)
    at = now()
    _, reason = _registration_status(db, data, user.code, at)
    if reason:
        raise ApiError(400, reason)
    ids = list(dict.fromkeys(group_ids))
    # Bloquea los grupos en orden fijo: dos alumnos no pueden ocupar el mismo último lugar.
    db.execute(select(ClassGroup.nrc).where(ClassGroup.nrc.in_(sorted(ids))).order_by(ClassGroup.nrc).with_for_update())
    view = registration(db, Data(db), user.code)
    options = {g["id"]: g for item in view["offer"] for g in item["groups"]}
    picked: list[dict] = []
    for nrc in ids:
        option = options.get(nrc)
        if option is None:
            raise ApiError(400, f"El NRC {nrc} no está disponible para ti en este periodo.")
        label = f"{data.course(option['courseKey'])['name']} ({option['section']})"
        if option["seats"] <= 0:
            raise ApiError(400, f"{label} ya no tiene lugares.")
        if option["conflict"] or any(sessions_overlap(s, o) for p in picked for s in option["sessions"] for o in p["sessions"]):
            raise ApiError(400, f"{label} choca con tu horario.")
        if any(p["courseKey"] == option["courseKey"] for p in picked):
            raise ApiError(400, f"Elegiste dos grupos de {data.course(option['courseKey'])['name']}; deja solo uno.")
        picked.append(option)

    opened = dict(db.execute(select(ClassGroup.nrc, ClassGroup.lms_opened_at).where(ClassGroup.nrc.in_(ids))).all())
    for option in picked:
        row = db.get(Enrollment, (option["id"], user.code))
        if row is None:
            db.add(Enrollment(nrc=option["id"], student_code=user.code, status="inscrito", source="inscripcion", enrolled_at=at))
        else:
            row.status, row.dropped_at, row.source, row.enrolled_at, row.lms_joined_at = "inscrito", None, "inscripcion", at, None
        if opened[option["id"]] is not None:
            # El aula ya existe (grupo que empezó antes): la invitación llega de una vez.
            notify_invitation(db, data, [user.code], option["courseKey"], option["professorName"])
    db.flush()
    return registration(db, Data(db), user.code)


def unregister(db: Session, user: AuthUser, nrc: str) -> dict:
    """`student.unregister`: suelta un grupo que agendó en el periodo abierto (libera el lugar)."""
    data = Data(db)
    _, reason = _registration_status(db, data, user.code, now())
    if reason:
        raise ApiError(400, reason)
    if nrc not in registration(db, data, user.code)["registeredIds"]:
        raise ApiError(404, "No agendaste ese grupo en este periodo.")
    row = db.get(Enrollment, (nrc, user.code))
    row.status, row.dropped_at = "baja", now()
    db.flush()
    return registration(db, Data(db), user.code)


# ============================================================ Alumno: invitaciones


def notify_invitation(db: Session, data: Data, codes: list[str], course_key: str, professor_name: str) -> None:
    """Aviso de invitación al aula."""
    notify(db, codes, "invitacion", f"Invitación a {data.course(course_key)['name']}",
           f"{professor_name} abrió el aula de la clase. Acepta la invitación para unirte.", "/alumno/clases")


def invitations(db: Session, data: Data, code: str) -> list[dict]:
    """`ClassInvitation[]`: grupos inscritos con aula abierta a los que aún no se une."""
    pending = (
        select(Enrollment.nrc).join(ClassGroup, ClassGroup.nrc == Enrollment.nrc)
        .where(Enrollment.student_code == code, Enrollment.status == "inscrito", Enrollment.lms_joined_at.is_(None),
               ClassGroup.lms_opened_at.is_not(None))
    )
    opened = dict(db.execute(select(ClassGroup.nrc, ClassGroup.lms_opened_at).where(ClassGroup.nrc.in_(pending))).all())
    return [{"group": g, "course": data.course(g["courseKey"]), "openedAt": iso(opened[g["id"]])}
            for g in data.groups(ClassGroup.nrc.in_(pending))]


def accept_invitation(db: Session, user: AuthUser, nrc: str) -> None:
    """`student.acceptInvitation`: el grupo aparece en sus clases."""
    if not any(i["group"]["id"] == nrc for i in invitations(db, Data(db), user.code)):
        raise ApiError(404, "No tienes una invitación a esa clase.")
    db.get(Enrollment, (nrc, user.code)).lms_joined_at = now()


# ============================================================ Profesor: asignaciones


def _assigned(db: Session, data: Data, code: str, nrc: str) -> ClassGroup:
    """Grupo asignado al profesor en el calendario o 404."""
    group = db.get(ClassGroup, nrc)
    if group is None or group.professor_code != code or group.calendar != data.calendar:
        raise ApiError(404, "El grupo no existe o no te lo asignaron.")
    return group


def _board_blocker(db: Session, data: Data) -> str | None:
    """Motivo por el que aún no se puede crear el tablón (None = ya se puede)."""
    windows = _windows(db, data)
    at = now()
    if not windows:
        return "Control Escolar aún no programa el registro de materias."
    if any(_window_status(w, at) != "cerrado" for w in windows):
        return "El registro de materias sigue abierto o programado."
    return None


def assignments(db: Session, data: Data, code: str) -> dict:
    """`TeacherAssignmentsView`: grupos asignados con su estado y si ya se puede crear el tablón."""
    rows = list(db.scalars(select(ClassGroup).where(ClassGroup.professor_code == code, ClassGroup.calendar == data.calendar)))
    groups = {g["id"]: g for g in data.groups(ClassGroup.nrc.in_([r.nrc for r in rows]))} if rows else {}
    proposals = _latest_proposals(db, [r.nrc for r in rows])
    items = [
        {"group": groups[r.nrc], "course": data.course(r.course_key), "capacity": r.capacity,
         "enrolled": len(groups[r.nrc]["studentCodes"]), "assignmentStatus": r.assignment_status,
         "lmsOpen": r.lms_opened_at is not None, "proposal": _proposal_json(proposals.get(r.nrc))}
        for r in rows
    ]
    items.sort(key=lambda i: (i["lmsOpen"], i["course"]["name"], i["group"]["section"]))
    return {"items": items, "boardBlocker": _board_blocker(db, data)}


def accept_assignment(db: Session, user: AuthUser, nrc: str) -> None:
    """`teacher.acceptAssignment`: acepta el grupo con su horario actual (retira una propuesta pendiente)."""
    group = _assigned(db, Data(db), user.code, nrc)
    db.execute(delete(GroupProposal).where(GroupProposal.nrc == nrc, GroupProposal.status == "pendiente"))
    group.assignment_status = "aceptada"


def propose(db: Session, user: AuthUser, nrc: str, sessions: list[dict], note: str) -> dict:
    """`teacher.propose`: otro horario para el grupo (reemplaza una propuesta pendiente)."""
    data = Data(db)
    _lock_offer(db)
    group = _assigned(db, data, user.code, nrc)
    if group.lms_opened_at is not None:
        raise ApiError(400, "El aula ya está abierta; el horario ya no se puede cambiar desde aquí.")
    reason = _session_conflict(sessions, user.code, _calendar_groups(db, data, {nrc}))
    if reason:
        raise ApiError(400, CHECK_FIELDS, {"sessions": [reason]})
    db.execute(delete(GroupProposal).where(GroupProposal.nrc == nrc, GroupProposal.status == "pendiente"))
    db.flush()
    proposal = GroupProposal(nrc=nrc, professor_code=user.code, sessions=sessions, note=note, created_at=now())
    db.add(proposal)
    group.assignment_status = "propuesta"
    course = data.course(group.course_key)
    notify(db, _admin_codes(db), "propuesta", f"Propuesta de horario: {course['name']} {group.section}",
           f"{user.name} propone otro horario. {note}", "/admin/oferta?vista=propuestas")
    db.flush()
    return _proposal_json(proposal)


def open_board(db: Session, user: AuthUser, nrc: str, color: str, description: str, welcome: str) -> dict:
    """
    `teacher.openBoard`: crea el tablón de un grupo aceptado una vez cerrado
    el registro, con un aviso de bienvenida opcional, e invita a sus alumnos.
    """
    data = Data(db)
    group = _assigned(db, data, user.code, nrc)
    if group.lms_opened_at is not None:
        raise ApiError(409, "El tablón de este grupo ya existe.")
    if group.assignment_status != "aceptada":
        raise ApiError(400, "Primero acepta el grupo (o espera la respuesta a tu propuesta).")
    blocker = _board_blocker(db, data)
    if blocker:
        raise ApiError(400, blocker)
    at = now()
    group.lms_color, group.lms_description, group.lms_opened_at = color, description, at
    if welcome:
        db.add(Announcement(nrc=nrc, author_code=user.code, body=welcome, created_at=at))
    students = data.group(nrc)["studentCodes"]
    notify_invitation(db, data, students, group.course_key, user.name)
    db.flush()
    return Data(db).group(nrc)
