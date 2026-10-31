"""
Portal del profesor (`/teaching/*`, docs/PropuestaBACKEND.md §6.5). Todo se
filtra por los grupos del profesor del token; un grupo ajeno responde 404.
"""
from urllib.parse import quote

from fastapi import APIRouter, Request, Response

from app.api.me import read_uploads
from app.core.deps import DB, Profesor
from app.core.errors import ApiError
from app.schemas.bodies import AnnouncementBody, BoardBody, GradesBody, ProposalBody, TaskBody, UpdateClassBody, validate
from app.services import offer, student, teacher
from app.services.data import Data

router = APIRouter(prefix="/teaching", tags=["profesor"])


@router.get("/classes")
def classes(user: Profesor, db: DB):
    """`TeacherClassView[]`."""
    return teacher.classes(Data(db), user.code)


@router.get("/classes/{class_id}")
def class_detail(class_id: str, user: Profesor, db: DB):
    """Aula del grupo: indicadores, actividades, avisos y lista de alumnos."""
    return teacher.class_detail(Data(db), user.code, class_id)


@router.put("/classes/{class_id}")
def update_class(class_id: str, body: UpdateClassBody, user: Profesor, db: DB):
    """Cambia la portada del aula (color y descripción)."""
    return teacher.update_class(db, user, class_id, body.model_dump())


@router.post("/classes/{class_id}/announcements", status_code=201)
def post_announcement(class_id: str, body: AnnouncementBody, user: Profesor, db: DB):
    """Publica un aviso en el tablón."""
    return teacher.post_announcement(db, user, class_id, body.body)


@router.delete("/classes/{class_id}/announcements/{announcement_id}", status_code=204)
def delete_announcement(class_id: str, announcement_id: str, user: Profesor, db: DB) -> Response:
    """Borra un aviso del tablón."""
    teacher.delete_announcement(db, user, class_id, announcement_id)
    return Response(status_code=204)


@router.get("/tasks")
def tasks(user: Profesor, db: DB, classId: str | None = None):
    """`TeacherTaskView[]` de todos sus grupos (o de uno)."""
    return teacher.all_tasks(Data(db), user.code, classId)


async def _task_form(request: Request) -> tuple[dict, list[tuple[str, str, bytes]]]:
    """Campos y archivos del formulario multipart de una actividad, ya validados."""
    form, uploads = await read_uploads(request)
    fields = {
        "classIds": form.getlist("classIds"),
        "title": form.get("title") or "",
        "description": form.get("description") or "",
        "mode": form.get("mode"),
        "category": form.get("category"),
        "weight": form.get("weight"),
        "dueAt": form.get("dueAt"),
        "templateIds": form.getlist("templateIds"),
        "keepAttachmentIds": form.getlist("keepAttachmentIds"),
        "announce": str(form.get("announce") or "").lower() in ("on", "true", "1"),
    }
    return validate(TaskBody, fields).model_dump(), uploads


@router.post("/tasks", status_code=201)
async def create_task(request: Request, user: Profesor, db: DB):
    """Publica una actividad en uno o varios grupos (multipart)."""
    body, uploads = await _task_form(request)
    if not body["classIds"]:
        raise ApiError(422, "Revisa los campos marcados.", {"classIds": ["Elige al menos un grupo."]})
    return teacher.create_task(db, user, body, uploads)


@router.get("/classes/{class_id}/tasks/{task_id}")
def task(class_id: str, task_id: str, user: Profesor, db: DB):
    """Actividad con una fila de evaluación por alumno inscrito."""
    return teacher.task_detail(Data(db), user.code, class_id, task_id)


@router.put("/classes/{class_id}/tasks/{task_id}")
async def update_task(class_id: str, task_id: str, request: Request, user: Profesor, db: DB):
    """Edita una actividad (multipart)."""
    body, uploads = await _task_form(request)
    return teacher.update_task(db, user, class_id, task_id, body, uploads)


@router.delete("/classes/{class_id}/tasks/{task_id}", status_code=204)
def delete_task(class_id: str, task_id: str, user: Profesor, db: DB) -> Response:
    """Borra una actividad con sus entregas, calificaciones y archivos."""
    teacher.delete_task(db, user, class_id, task_id)
    return Response(status_code=204)


@router.put("/classes/{class_id}/tasks/{task_id}/grades")
def grade(class_id: str, task_id: str, body: GradesBody, user: Profesor, db: DB):
    """Guarda las calificaciones (todo o nada); `{ updated }`."""
    return {"updated": teacher.grade(db, user, class_id, task_id, [g.model_dump() for g in body.grades])}


@router.get("/review-queue")
def review_queue(user: Profesor, db: DB):
    """`ReviewItem[]`."""
    return teacher.review_queue(Data(db), user.code)


@router.get("/upcoming")
def upcoming(user: Profesor, db: DB, days: int = 7):
    """`UpcomingTaskView[]` de los próximos `days` días."""
    return teacher.upcoming(Data(db), user.code, max(0, min(days, 365)))


@router.get("/schedule")
def schedule(user: Profesor, db: DB):
    """`ScheduleEntry[]`."""
    data = Data(db)
    return student.schedule(data, data.assigned_groups(user.code))


@router.get("/classes/{class_id}/gradebook")
def gradebook(class_id: str, user: Profesor, db: DB):
    """`Gradebook`."""
    return teacher.gradebook(Data(db), user.code, class_id)


@router.get("/classes/{class_id}/gradebook.csv")
def gradebook_csv(class_id: str, user: Profesor, db: DB) -> Response:
    """Libreta en CSV (UTF-8 con BOM, se abre bien en Excel)."""
    name, csv = teacher.gradebook_csv(Data(db), user.code, class_id)
    return Response(csv.encode("utf-8"), media_type="text/csv; charset=utf-8", headers={
        "Content-Disposition": f"attachment; filename*=UTF-8''{quote(name)}",
        "Cache-Control": "private, no-store",
    })


@router.get("/students")
def students(user: Profesor, db: DB):
    """`TeacherStudentRow[]`."""
    return teacher.students(Data(db), user.code)


@router.get("/committed-weights")
def committed_weights(user: Profesor, db: DB, excludeTaskId: str | None = None):
    """`{ NRC: ponderación usada }`."""
    return teacher.committed_weights(Data(db), user.code, excludeTaskId)


# ============================================================ Asignaciones (Fase 10)


@router.get("/assignments")
def assignments(user: Profesor, db: DB):
    """`TeacherAssignmentsView`: grupos que le asignaron y si ya puede crear el tablón."""
    return offer.assignments(db, Data(db), user.code)


@router.post("/assignments/{nrc}/accept", status_code=204)
def accept_assignment(nrc: str, user: Profesor, db: DB) -> Response:
    """Acepta el grupo con su horario actual."""
    offer.accept_assignment(db, user, nrc)
    return Response(status_code=204)


@router.post("/assignments/{nrc}/proposal", status_code=201)
def propose(nrc: str, body: ProposalBody, user: Profesor, db: DB):
    """Propone otro horario; lo resuelve el administrativo."""
    data = body.model_dump()
    return offer.propose(db, user, nrc, data["sessions"], data["note"])


@router.post("/assignments/{nrc}/board", status_code=201)
def open_board(nrc: str, body: BoardBody, user: Profesor, db: DB):
    """Crea el tablón del grupo (cerrado el registro) e invita a sus alumnos."""
    return offer.open_board(db, user, nrc, body.color, body.description, body.welcome)
