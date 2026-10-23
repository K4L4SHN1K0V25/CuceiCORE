"""
Portal del profesor: vistas de lectura y acciones (clases, avisos,
actividades y calificaciones).

Equivale a `frontend/src/services/teacher.ts` y
`frontend/src/lib/actions/teacher.ts`. Todo se filtra por
`class_groups.professor_code = código del token`: un grupo ajeno responde 404.
Los promedios usan `services/academic.py`, igual que el portal del alumno.
"""
from __future__ import annotations

import uuid
from datetime import time

from sqlalchemy import delete, select, text
from sqlalchemy.orm import Session

from app.core.clock import now, parse_iso
from app.core.deps import AuthUser, audit_as
from app.core.errors import ApiError
from app.models import (
    Announcement,
    ClassGroup,
    ClassSession,
    Enrollment,
    File,
    Submission,
    Task,
    TaskAttachment,
    User,
)
from app.services import student
from app.services.academic import average, class_grade_summary, is_passing, sessions_overlap, student_task_status
from app.services.data import Data, es_key, to_int_id

# ============================================================ Utilidades


def _subs_by_student(data: Data, tasks: list[dict]) -> dict[str, dict[str, dict]]:
    """Entregas de unas tareas: `mapa[alumno][tarea]`."""
    result: dict[str, dict[str, dict]] = {}
    for sub in data.submissions([t["id"] for t in tasks]):
        result.setdefault(sub["studentCode"], {})[sub["taskId"]] = sub
    return result


def _awaits_review(sub: dict | None) -> bool:
    """Entrega en línea enviada y sin calificar."""
    return sub is not None and "submittedAt" in sub and "grade" not in sub


def own_group(data: Data, code: str, class_id: str) -> dict:
    """Grupo del profesor o 404."""
    group = next((g for g in data.taught_groups(code) if g["id"] == class_id), None)
    if group is None:
        raise ApiError(404, "La clase no existe o no es tuya.")
    return group


# ============================================================ Grupos


def _class_view(data: Data, group: dict, tasks: list[dict], subs: dict[str, dict[str, dict]]) -> dict:
    """`TeacherClassView`: indicadores de un grupo."""
    current = now()
    past_presencial = [t for t in tasks if t["mode"] == "presencial" and parse_iso(t["dueAt"]) < current]
    to_review = presencial_pending = 0
    averages = []
    for code in group["studentCodes"]:
        mine = subs.get(code, {})
        to_review += sum(1 for t in tasks if _awaits_review(mine.get(t["id"])))
        presencial_pending += sum(1 for t in past_presencial if "grade" not in mine.get(t["id"], {}))
        summary = class_grade_summary(tasks, mine)
        if summary["currentAverage"] is not None:
            averages.append(summary["currentAverage"])
    return {
        "group": group,
        "course": data.course(group["courseKey"]),
        "studentCount": len(group["studentCodes"]),
        "taskCount": len(tasks),
        "totalWeight": sum(t["weight"] for t in tasks),
        "toReviewCount": to_review,
        "presencialPendingCount": presencial_pending,
        "groupAverage": average(averages),
    }


def classes(data: Data, code: str) -> list[dict]:
    """`teacher.classes`: grupos del profesor con sus indicadores."""
    views = []
    for group in data.taught_groups(code):
        tasks = data.tasks([group["id"]])
        views.append(_class_view(data, group, tasks, _subs_by_student(data, tasks)))
    return views


def _task_view(task: dict, group: dict, course: dict, subs: list[dict]) -> dict:
    """`TeacherTaskView`: avance de entregas de una actividad (solo alumnos inscritos)."""
    mine = [s for s in subs if s["taskId"] == task["id"] and s["studentCode"] in group["studentCodes"]]
    return {
        "task": task,
        "group": group,
        "course": course,
        "studentCount": len(group["studentCodes"]),
        "submittedCount": sum(1 for s in mine if "submittedAt" in s),
        "gradedCount": sum(1 for s in mine if "grade" in s),
        "toReviewCount": sum(1 for s in mine if _awaits_review(s)),
    }


def _roster(data: Data, group: dict, tasks: list[dict], subs: dict[str, dict[str, dict]]) -> list[dict]:
    """`RosterRow[]` del grupo, por nombre."""
    current = now()
    rows = []
    for code in group["studentCodes"]:
        mine = subs.get(code, {})
        statuses = [student_task_status(t, mine.get(t["id"]), current) for t in tasks]
        rows.append({
            "student": {"code": code, "name": data.name(code)},
            "grades": class_grade_summary(tasks, mine),
            "missingCount": statuses.count("faltante"),
            "lateCount": statuses.count("entregada-tarde"),
        })
    return sorted(rows, key=lambda r: es_key(r["student"]["name"]))


def class_detail(data: Data, code: str, class_id: str) -> dict:
    """`teacher.class`: indicadores, actividades, avisos y lista de alumnos."""
    group = own_group(data, code, class_id)
    tasks = data.tasks([group["id"]])
    subs = _subs_by_student(data, tasks)
    view = _class_view(data, group, tasks, subs)
    flat = [s for per_student in subs.values() for s in per_student.values()]
    return {
        **view,
        "tasks": [_task_view(t, group, view["course"], flat) for t in tasks],
        "announcements": data.announcements(class_id),
        "roster": _roster(data, group, tasks, subs),
    }


# ============================================================ Seguimiento


def review_queue(data: Data, code: str) -> list[dict]:
    """`teacher.reviewQueue`: entregas sin calificar, las más antiguas primero."""
    groups = {g["id"]: g for g in data.taught_groups(code)}
    tasks = {t["id"]: t for t in data.tasks(list(groups))}
    items = []
    for sub in data.submissions(list(tasks)):
        if not _awaits_review(sub):
            continue
        task = tasks[sub["taskId"]]
        group = groups[task["classId"]]
        items.append({
            "submission": sub, "task": task, "group": group, "course": data.course(group["courseKey"]),
            "studentName": data.name(sub["studentCode"]), "late": sub["submittedAt"] > task["dueAt"],
        })
    return sorted(items, key=lambda i: i["submission"]["submittedAt"])


def upcoming(data: Data, code: str, days: int) -> list[dict]:
    """`teacher.upcoming`: actividades que vencen entre ahora y `days` días."""
    current = now()
    limit = current.timestamp() + days * 86400
    groups = {g["id"]: g for g in data.taught_groups(code)}
    tasks = [t for t in data.tasks(list(groups)) if current.timestamp() <= parse_iso(t["dueAt"]).timestamp() <= limit]
    subs = data.submissions([t["id"] for t in tasks])
    return [
        {
            "task": t, "group": groups[t["classId"]], "course": data.course(groups[t["classId"]]["courseKey"]),
            "submittedCount": sum(1 for s in subs if s["taskId"] == t["id"] and "submittedAt" in s),
            "studentCount": len(groups[t["classId"]]["studentCodes"]),
        }
        for t in tasks
    ]


def all_tasks(data: Data, code: str, class_id: str | None = None) -> list[dict]:
    """`teacher.tasks`: actividades de sus grupos (o de uno) por fecha límite."""
    groups = [g for g in data.taught_groups(code) if class_id is None or g["id"] == class_id]
    tasks = data.tasks([g["id"] for g in groups])
    subs = data.submissions([t["id"] for t in tasks])
    by_id = {g["id"]: g for g in groups}
    views = [_task_view(t, by_id[t["classId"]], data.course(by_id[t["classId"]]["courseKey"]), subs) for t in tasks]
    return sorted(views, key=lambda v: v["task"]["dueAt"])


def task_detail(data: Data, code: str, class_id: str, task_id: str) -> dict:
    """`teacher.task`: actividad con una fila de evaluación (`GradingRow`) por alumno inscrito."""
    group = own_group(data, code, class_id)
    task = next((t for t in data.tasks([class_id]) if t["id"] == task_id), None)
    if task is None:
        raise ApiError(404, "La actividad no existe.")
    subs = data.submissions([task_id])
    by_student = {s["studentCode"]: s for s in subs}
    current = now()
    rows = []
    for student_code in group["studentCodes"]:
        sub = by_student.get(student_code)
        row = {"student": {"code": student_code, "name": data.name(student_code)}, "status": student_task_status(task, sub, current)}
        if sub is not None:
            row["submission"] = sub
        rows.append(row)
    rows.sort(key=lambda r: es_key(r["student"]["name"]))
    return {**_task_view(task, group, data.course(group["courseKey"]), subs), "rows": rows}


def committed_weights(data: Data, code: str, exclude_task_id: str | None) -> dict[str, int]:
    """`teacher.committedWeights`: suma de pesos por grupo (sin una tarea al editarla)."""
    tasks = data.tasks([g["id"] for g in data.taught_groups(code)])
    result = {g["id"]: 0 for g in data.taught_groups(code)}
    for t in tasks:
        if t["id"] != exclude_task_id:
            result[t["classId"]] += t["weight"]
    return result


# ============================================================ Libreta


def gradebook(data: Data, code: str, class_id: str) -> dict:
    """`teacher.gradebook`: libreta del grupo con promedios por actividad y del grupo."""
    group = own_group(data, code, class_id)
    tasks = data.tasks([class_id])
    subs = _subs_by_student(data, tasks)
    current = now()
    rows = []
    for student_code in group["studentCodes"]:
        mine = subs.get(student_code, {})
        cells = []
        for t in tasks:
            sub = mine.get(t["id"])
            cell = {"status": student_task_status(t, sub, current)}
            if sub is not None and "grade" in sub:
                cell["grade"] = sub["grade"]
            cells.append(cell)
        rows.append({"student": {"code": student_code, "name": data.name(student_code)}, "cells": cells,
                     "grades": class_grade_summary(tasks, mine)})
    rows.sort(key=lambda r: es_key(r["student"]["name"]))
    averages = [r["grades"]["currentAverage"] for r in rows if r["grades"]["currentAverage"] is not None]
    return {
        "group": group,
        "course": data.course(group["courseKey"]),
        "tasks": tasks,
        "rows": rows,
        "taskAverages": [average([r["cells"][i]["grade"] for r in rows if "grade" in r["cells"][i]]) for i in range(len(tasks))],
        "groupAverage": average(averages),
        "passingCount": sum(1 for a in averages if is_passing(a)),
        "failingCount": sum(1 for a in averages if not is_passing(a)),
        "ungradedCount": len(rows) - len(averages),
    }


def gradebook_csv(data: Data, code: str, class_id: str) -> tuple[str, str]:
    """`teacher.gradebookCsv`: (nombre del archivo, CSV con BOM) igual al que generaba el frontend."""
    book = gradebook(data, code, class_id)

    def value(v) -> str:
        return '"' + str(v).replace('"', '""') + '"'

    header = ["Código", "Nombre", *[f"{t['title']} ({t['weight']} %)" for t in book["tasks"]], "Puntos (sobre 100)", "Promedio actual"]
    lines = [
        [r["student"]["code"], r["student"]["name"], *[c.get("grade", "") for c in r["cells"]],
         f"{r['grades']['earnedPoints']:.1f}",
         "" if r["grades"]["currentAverage"] is None else f"{r['grades']['currentAverage']:.1f}"]
        for r in book["rows"]
    ]
    csv = "﻿" + "\r\n".join(",".join(value(v) for v in line) for line in [header, *lines])
    group, course = book["group"], book["course"]
    return f"Calificaciones_{course['key']}_{group['section']}_NRC{group['id']}.csv", csv


def students(data: Data, code: str) -> list[dict]:
    """`teacher.students`: una fila por alumno y grupo."""
    rows = []
    for group in data.taught_groups(code):
        tasks = data.tasks([group["id"]])
        course = data.course(group["courseKey"])
        rows += [{**r, "group": group, "course": course} for r in _roster(data, group, tasks, _subs_by_student(data, tasks))]
    return rows


# ============================================================ Acciones: clases


def _clock(value: str) -> time:
    """'13:00' → time(13, 0)."""
    hours, minutes = value.split(":")
    return time(int(hours), int(minutes))


def _validate_group_rules(db: Session, data: Data, professor: str, sessions: list[dict], codes: list[str], exclude: str | None = None) -> None:
    """Sesiones sin traslapes, sin choques con otros grupos del profesor y alumnos existentes."""
    for i, a in enumerate(sessions):
        if any(sessions_overlap(a, b) for b in sessions[i + 1:]):
            raise ApiError(400, "Revisa los campos marcados.", {"sessions": ["Dos sesiones del grupo se traslapan."]})
    for other in data.taught_groups(professor):
        if other["id"] != exclude and any(sessions_overlap(s, o) for s in sessions for o in other["sessions"]):
            raise ApiError(400, "Revisa los campos marcados.",
                           {"sessions": [f"Una sesión choca con tu grupo {other['section']} (NRC {other['id']})."]})
    known = {s["code"] for s in data.directory}
    if any(c not in known for c in codes):
        raise ApiError(400, "Revisa los campos marcados.", {"studentCodes": ["Hay alumnos que no existen."]})


def _lock_professor(db: Session, code: str) -> None:
    """Serializa los cambios de grupos del profesor (choques de horario entre peticiones simultáneas)."""
    db.execute(select(User.code).where(User.code == code).with_for_update())


def _set_sessions(db: Session, nrc: str, sessions: list[dict]) -> None:
    """Reemplaza las sesiones semanales del grupo."""
    db.execute(delete(ClassSession).where(ClassSession.nrc == nrc))
    for s in sessions:
        db.add(ClassSession(nrc=nrc, weekday=s["day"], start_time=_clock(s["start"]), end_time=_clock(s["end"]), room=s["room"]))


def _set_students(db: Session, nrc: str, codes: list[str]) -> None:
    """
    Ajusta la lista: inscribe (o reactiva) a los nuevos y da de baja a los que
    se quitaron. Las bajas no borran la fila, así las entregas se conservan.
    """
    current = now()
    rows = {e.student_code: e for e in db.scalars(select(Enrollment).where(Enrollment.nrc == nrc))}
    for code in codes:
        row = rows.get(code)
        if row is None:
            db.add(Enrollment(nrc=nrc, student_code=code, status="inscrito", source="profesor", enrolled_at=current))
        elif row.status == "baja":
            row.status, row.dropped_at, row.source, row.enrolled_at = "inscrito", None, "profesor", current
    for code, row in rows.items():
        if code not in codes and row.status == "inscrito":
            row.status, row.dropped_at = "baja", current


def create_class(db: Session, user: AuthUser, body: dict) -> dict:
    """`teacher.createClass`: nuevo grupo con NRC de la secuencia `acad.nrc_seq`."""
    data = Data(db)
    if body["courseKey"] not in data.courses:
        raise ApiError(422, "Revisa los campos marcados.", {"courseKey": ["Elige una materia."]})
    _lock_professor(db, user.code)
    codes = list(dict.fromkeys(body["studentCodes"]))
    duplicate = db.scalar(select(ClassGroup.nrc).where(
        ClassGroup.course_key == body["courseKey"], ClassGroup.section == body["section"], ClassGroup.calendar == data.calendar,
    ))
    if duplicate:
        raise ApiError(400, "Revisa los campos marcados.", {"section": ["Ya existe un grupo de esta materia con esa sección."]})
    _validate_group_rules(db, data, user.code, body["sessions"], codes)

    nrc = str(db.scalar(text("SELECT nextval('acad.nrc_seq')")))
    db.add(ClassGroup(
        nrc=nrc, course_key=body["courseKey"], section=body["section"], calendar=data.calendar,
        # shortcut: carrera piloto fija; con más carreras vendría de la materia o del profesor.
        career_key="INCO", professor_code=user.code,
        # Grupo propio del profesor: no forma parte de la oferta, el cupo no se usa.
        capacity=200, origin="profesor", lms_color=body["color"], lms_description=body["description"],
    ))
    db.flush()
    _set_sessions(db, nrc, body["sessions"])
    _set_students(db, nrc, codes)
    db.flush()
    return Data(db).group(nrc)


def update_class(db: Session, user: AuthUser, class_id: str, body: dict) -> dict:
    """`teacher.updateClass`: portada, horario y lista (la materia y la sección no cambian)."""
    data = Data(db)
    _lock_professor(db, user.code)
    own_group(data, user.code, class_id)
    codes = list(dict.fromkeys(body["studentCodes"]))
    _validate_group_rules(db, data, user.code, body["sessions"], codes, exclude=class_id)
    group = db.get(ClassGroup, class_id)
    group.lms_color, group.lms_description = body["color"], body["description"]
    _set_sessions(db, class_id, body["sessions"])
    _set_students(db, class_id, codes)
    db.flush()
    return Data(db).group(class_id)


# ============================================================ Acciones: avisos


def post_announcement(db: Session, user: AuthUser, class_id: str, body: str) -> dict:
    """`teacher.postAnnouncement`."""
    own_group(Data(db), user.code, class_id)
    row = Announcement(nrc=class_id, author_code=user.code, body=body, created_at=now())
    db.add(row)
    db.flush()
    return Data(db).announcement_json(row)


def delete_announcement(db: Session, user: AuthUser, class_id: str, announcement_id: str) -> None:
    """`teacher.deleteAnnouncement`."""
    own_group(Data(db), user.code, class_id)
    numeric = to_int_id(announcement_id)
    row = db.get(Announcement, numeric) if numeric is not None else None
    if row is None or row.nrc != class_id:
        raise ApiError(404, "El aviso no existe.")
    db.delete(row)


# ============================================================ Acciones: actividades


def _lock_groups_and_check_weight(db: Session, data: Data, groups: list[dict], weight: int, exclude_task: int | None) -> None:
    """Bloquea los grupos y verifica que la suma de ponderaciones no pase de 100 %."""
    db.execute(select(ClassGroup.nrc).where(ClassGroup.nrc.in_([g["id"] for g in groups])).order_by(ClassGroup.nrc).with_for_update())
    for group in groups:
        committed = sum(
            w for task_id, w in db.execute(select(Task.id, Task.weight).where(Task.nrc == group["id"])) if task_id != exclude_task
        )
        if committed + weight > 100:
            raise ApiError(400, "Revisa los campos marcados.",
                           {"weight": [f"En el grupo {group['section']} (NRC {group['id']}) solo queda {100 - committed} % por asignar."]})


def _templates(db: Session, template_ids: list[str]) -> list[File]:
    """Plantillas institucionales elegidas (422 si alguna no existe o no es plantilla)."""
    found = []
    for raw in template_ids:
        try:
            row = db.get(File, uuid.UUID(raw))
        except ValueError:
            row = None
        if row is None or row.kind != "plantilla":
            raise ApiError(422, "Revisa los campos marcados.", {"templateIds": ["Plantilla desconocida."]})
        found.append(row)
    return found


def create_task(db: Session, user: AuthUser, body: dict, uploads: list[tuple[str, str, bytes]]) -> list[dict]:
    """
    `teacher.createTask`: una actividad por grupo, cada una con su copia del
    material (el acceso a los archivos depende del grupo) y aviso opcional.
    """
    data = Data(db)
    student.check_files(uploads, required=False)
    taught = {g["id"]: g for g in data.taught_groups(user.code)}
    groups = [taught.get(c) for c in dict.fromkeys(body["classIds"])]
    if not groups or any(g is None for g in groups):
        raise ApiError(400, "Alguno de los grupos no existe o no es tuyo.")
    templates = _templates(db, body["templateIds"])
    _lock_groups_and_check_weight(db, data, groups, body["weight"], None)

    created_at = now()
    created = []
    for group in groups:
        task = Task(nrc=group["id"], title=body["title"], description=body["description"], mode=body["mode"],
                    category=body["category"], weight=body["weight"], due_at=body["dueAt"], created_by=user.code, created_at=created_at)
        db.add(task)
        db.flush()
        material = [
            student.store_file(db, kind="material", owner=user.code, nrc=group["id"], name=n, mime=m, content=c,
                               key_prefix=f"material/{group['id']}/{task.id}")
            for n, m, c in uploads
        ]
        for f in [*templates, *material]:
            db.add(TaskAttachment(task_id=task.id, file_id=f.id))
        if body["announce"]:
            db.add(Announcement(
                nrc=group["id"], author_code=user.code, task_id=task.id, created_at=created_at,
                body=f"Nueva actividad publicada: «{task.title}» ({task.category}, {task.weight} %). Revisa los detalles en Trabajo de clase.",
            ))
        db.flush()
        db.refresh(task)
        created.append(Data.task_json(task))
    return created


def _own_task(db: Session, data: Data, user: AuthUser, class_id: str, task_id: str) -> tuple[dict, Task]:
    """Grupo y actividad del profesor, o 404."""
    group = own_group(data, user.code, class_id)
    numeric = to_int_id(task_id)
    task = db.get(Task, numeric) if numeric is not None else None
    if task is None or task.nrc != class_id:
        raise ApiError(404, "La actividad no existe.")
    return group, task


def update_task(db: Session, user: AuthUser, class_id: str, task_id: str, body: dict, uploads: list[tuple[str, str, bytes]]) -> dict:
    """`teacher.updateTask`: conserva los adjuntos de `keepAttachmentIds`, borra los demás y agrega los nuevos."""
    data = Data(db)
    student.check_files(uploads, required=False)
    group, task = _own_task(db, data, user, class_id, task_id)
    templates = _templates(db, body["templateIds"])
    _lock_groups_and_check_weight(db, data, [group], body["weight"], task.id)
    has_submissions = db.scalar(select(Submission.task_id).where(Submission.task_id == task.id, Submission.submitted_at.is_not(None)).limit(1))
    if task.mode != body["mode"] and has_submissions is not None:
        raise ApiError(400, "Revisa los campos marcados.", {"mode": ["No puedes cambiar la modalidad: ya hay entregas de alumnos."]})

    material = [f for f in task.attachments if f.kind != "plantilla"]
    kept = [f for f in material if str(f.id) in body["keepAttachmentIds"]]
    removed = [f for f in material if f not in kept]
    db.execute(delete(TaskAttachment).where(TaskAttachment.task_id == task.id))
    # La colección cargada ya no refleja la tabla: se descarta para que el ORM no la sincronice.
    db.expire(task, ["attachments"])
    student.delete_files(db, removed)
    new_files = [
        student.store_file(db, kind="material", owner=user.code, nrc=class_id, name=n, mime=m, content=c,
                           key_prefix=f"material/{class_id}/{task.id}")
        for n, m, c in uploads
    ]
    for f in [*templates, *kept, *new_files]:
        db.add(TaskAttachment(task_id=task.id, file_id=f.id))
    task.title, task.description, task.mode = body["title"], body["description"], body["mode"]
    task.category, task.weight, task.due_at = body["category"], body["weight"], body["dueAt"]
    db.flush()
    db.expire(task, ["attachments"])
    return Data.task_json(task)


def delete_task(db: Session, user: AuthUser, class_id: str, task_id: str) -> None:
    """`teacher.deleteTask`: borra la actividad con sus entregas, calificaciones y archivos."""
    _, task = _own_task(db, Data(db), user, class_id, task_id)
    audit_as(db, user.code)  # borrar entregas calificadas queda en la auditoría
    files = [f for f in task.attachments if f.kind != "plantilla"]
    files += [f for s in task.submissions for f in s.files]
    db.delete(task)  # CASCADE: adjuntos, entregas y sus archivos; los avisos quedan sin task_id
    db.flush()
    student.delete_files(db, files)


# ============================================================ Acciones: calificaciones


def grade(db: Session, user: AuthUser, class_id: str, task_id: str, grades: list[dict]) -> int:
    """
    `teacher.grade`: todo o nada. Por cada fila:
      - Calificación con valor: crea o actualiza (en presenciales crea el registro).
      - `null`: retira la calificación (si hubo entrega vuelve a "por revisar";
        si no, se borra el registro).
    Solo cambia `gradedAt` en las filas modificadas. Devuelve cuántas cambiaron.
    """
    data = Data(db)
    group, task = _own_task(db, data, user, class_id, task_id)
    field_errors = {}
    for row in grades:
        if row["studentCode"] not in group["studentCodes"]:
            field_errors[row["studentCode"]] = ["El alumno no está inscrito en el grupo."]
        elif row["grade"] is not None and not 0 <= row["grade"] <= 100:
            field_errors[row["studentCode"]] = ["Entero de 0 a 100."]
    if field_errors:
        raise ApiError(422, "Hay calificaciones inválidas.", field_errors)

    audit_as(db, user.code)
    current = now()
    changed = 0
    for row in grades:
        code, value, feedback = row["studentCode"], row["grade"], row["feedback"].strip()[:500]
        sub = db.get(Submission, (task.id, code))
        if value is None:
            if sub is None or sub.grade is None:
                continue  # nada que retirar
            changed += 1
            if sub.submitted_at is not None:
                sub.grade = sub.feedback = sub.graded_at = sub.graded_by = None
            else:
                db.delete(sub)
            continue
        if sub is not None and sub.grade == value and (sub.feedback or "") == feedback:
            continue  # sin cambios
        changed += 1
        if sub is None:
            db.add(Submission(task_id=task.id, student_code=code, grade=value, feedback=feedback or None,
                              graded_at=current, graded_by=user.code))
        else:
            sub.grade, sub.feedback, sub.graded_at, sub.graded_by = value, feedback or None, current, user.code
    db.flush()
    return changed
