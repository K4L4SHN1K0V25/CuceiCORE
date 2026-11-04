"""
Lectura de la base y conversión a JSON con la forma EXACTA de los tipos del
frontend (`frontend/src/types/*.ts`): `Course`, `ClassGroup`, `Task`,
`Submission`, `Announcement`, `StudentRequest`, `SchoolCase`...

Regla importante de la forma: los campos opcionales de TypeScript (`grade?`,
`submittedAt?`, `note?`...) se OMITEN cuando no tienen valor, porque el
frontend pregunta `grade !== undefined`; los campos `| null` sí van como null.

`Data` se crea una vez por petición y memoriza los catálogos que lee
(materias, nombres), así una vista que los usa muchas veces no repite consultas.
"""
from __future__ import annotations

import hashlib
import unicodedata
from functools import cached_property

from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

from app.core.clock import hhmm, iso
from app.models.adm import DOCUMENT_TYPES
from app.models import (
    Calendar,
    Career,
    Case,
    CaseTopic,
    ClassGroup,
    Course,
    CoursePrerequisite,
    CurriculumItem,
    Enrollment,
    File,
    KardexEntry,
    Request,
    StudentProfile,
    Submission,
    Task,
    User,
    UserRole,
    Announcement,
)


def es_key(text: str) -> str:
    """
    Clave para ordenar texto en español sin distinguir acentos ni mayúsculas
    (aproxima `localeCompare(x, "es")` del frontend).
    """
    decomposed = unicodedata.normalize("NFD", text.casefold())
    return "".join(c for c in decomposed if not unicodedata.combining(c))


def matches(query: str | None, *values: str) -> bool:
    """Búsqueda sin acentos: ¿algún valor contiene el texto? (sin texto = sí)."""
    if not query or not query.strip():
        return True
    needle = es_key(query.strip())
    return any(needle in es_key(v) for v in values)


def to_int_id(value: str) -> int | None:
    """Id de tarea o aviso: la API los recibe como texto; None si no es un entero válido."""
    return int(value) if value.isdigit() and len(value) < 10 else None


def file_json(f: File) -> dict:
    """`FileAttachment`."""
    return {"id": str(f.id), "name": f.name, "size": f.size_bytes, "mimeType": f.mime_type}


def payment_reference(code: str, folio: str) -> str:
    """
    Referencia de pago de 30 dígitos al estilo SIATCE: código del alumno + 21
    dígitos derivados del folio. Es estable (no se guarda: siempre se recalcula
    igual) y no se repite porque el folio es único.
    """
    digits = str(int.from_bytes(hashlib.sha256(folio.encode()).digest()[:12], "big")).zfill(21)[-21:]
    return f"{code}{digits}"


def _drop_none(data: dict) -> dict:
    """Quita las claves con None (campos opcionales `?` de TypeScript)."""
    return {k: v for k, v in data.items() if v is not None}


class Data:
    """Consultas de lectura de una petición."""

    def __init__(self, db: Session) -> None:
        self.db = db

    # ------------------------------------------------------------ catálogos

    @cached_property
    def calendar(self) -> str:
        """Calendario en curso, p. ej. '2026B'."""
        return self.db.scalar(select(Calendar.code).where(Calendar.is_current))

    @cached_property
    def courses(self) -> dict[str, dict]:
        """
        Materias de la malla (`Course`) por clave, en orden de semestre y clave.
        shortcut: una sola carrera (INCO, el piloto); con más carreras habría
        que filtrar por la carrera del alumno o del grupo.
        """
        prerequisites: dict[str, list[str]] = {}
        for p in self.db.scalars(select(CoursePrerequisite).order_by(CoursePrerequisite.prerequisite_key)):
            prerequisites.setdefault(p.course_key, []).append(p.prerequisite_key)
        rows = self.db.execute(
            select(Course, CurriculumItem).join(CurriculumItem, CurriculumItem.course_key == Course.key)
            .order_by(CurriculumItem.semester, Course.key)
        ).all()
        return {
            course.key: {
                "key": course.key,
                "name": course.name,
                "credits": course.credits,
                "semester": item.semester,
                "area": item.area,
                "prerequisites": prerequisites.get(course.key, []),
            }
            for course, item in rows
        }

    @property
    def curriculum(self) -> list[dict]:
        """Malla completa en orden."""
        return list(self.courses.values())

    def course(self, key: str) -> dict:
        """Materia por clave (una clave inexistente es un error de datos)."""
        return self.courses[key]

    @cached_property
    def total_credits(self) -> int:
        """Créditos requeridos de la carrera."""
        return self.db.scalar(select(Career.total_credits).limit(1)) or 0

    @cached_property
    def _users(self) -> dict[str, User]:
        """
        Todas las personas por código (nombre y correo).
        shortcut: se cargan completas porque el piloto tiene decenas de
        personas; con miles, consultar solo los códigos necesarios.
        """
        return {u.code: u for u in self.db.scalars(select(User))}

    def name(self, code: str | None) -> str:
        """Nombre de una persona; si el código no existe, el propio código."""
        if code is None:
            return ""
        user = self._users.get(code)
        return user.name if user else code

    def email(self, code: str) -> str | None:
        """Correo de quien tiene acceso a la plataforma (None si no tiene cuenta)."""
        user = self._users.get(code)
        return user.email if user and user.password_hash else None

    @cached_property
    def directory(self) -> list[dict]:
        """Alumnos (`StudentSummary`) ordenados por nombre."""
        codes = self.db.scalars(select(UserRole.user_code).where(UserRole.role == "alumno"))
        students = [{"code": c, "name": self.name(c)} for c in codes]
        return sorted(students, key=lambda s: es_key(s["name"]))

    @cached_property
    def staff(self) -> list[dict]:
        """Personal administrativo (`StaffMember`) ordenado por nombre."""
        users = self.db.scalars(
            select(User).join(UserRole, UserRole.user_code == User.code)
            .where(UserRole.role == "admin", User.is_active)
            .options(selectinload(User.area))
        )
        staff = [{"code": u.code, "name": u.name, "department": u.area.name if u.area else ""} for u in users]
        return sorted(staff, key=lambda s: es_key(s["name"]))

    def staff_name(self, code: str | None) -> str | None:
        """Nombre de un administrativo, o None si el código no lo es."""
        return next((s["name"] for s in self.staff if s["code"] == code), None)

    # ------------------------------------------------------------ grupos

    def _group_json(self, g: ClassGroup, students: list[str]) -> dict:
        """`ClassGroup` (con sus sesiones y la lista de inscritos)."""
        professor = g.professor
        sessions = sorted(g.sessions, key=lambda s: (s.weekday, s.start_time))
        return {
            "id": g.nrc,
            "courseKey": g.course_key,
            "section": g.section,
            "calendar": g.calendar,
            # Solo los profesores con cuenta tienen código para el frontend.
            "professorCode": professor.code if professor and professor.password_hash else None,
            "professorName": professor.name if professor else "Por asignar",
            "sessions": [
                {"day": s.weekday, "start": hhmm(s.start_time), "end": hhmm(s.end_time), "room": s.room}
                for s in sessions
            ],
            "studentCodes": students,
            "lms": {"description": g.lms_description, "color": g.lms_color},
        }

    def groups(self, *conditions) -> list[dict]:
        """Grupos del calendario en curso que cumplen las condiciones, ordenados por NRC."""
        rows = list(self.db.scalars(
            select(ClassGroup)
            .where(ClassGroup.calendar == self.calendar, *conditions)
            .options(selectinload(ClassGroup.sessions), selectinload(ClassGroup.professor))
            .order_by(ClassGroup.nrc)
        ))
        enrolled: dict[str, list[str]] = {g.nrc: [] for g in rows}
        if rows:
            for nrc, code in self.db.execute(
                select(Enrollment.nrc, Enrollment.student_code)
                .where(Enrollment.nrc.in_(enrolled), Enrollment.status == "inscrito")
                .order_by(Enrollment.enrolled_at, Enrollment.student_code)
            ):
                enrolled[nrc].append(code)
        return [self._group_json(g, enrolled[g.nrc]) for g in rows]

    def group(self, nrc: str) -> dict | None:
        """Un grupo del calendario en curso, o None."""
        found = self.groups(ClassGroup.nrc == nrc)
        return found[0] if found else None

    def student_groups(self, code: str) -> list[dict]:
        """Grupos en los que el alumno está inscrito (activo): su horario y sus choques."""
        mine = select(Enrollment.nrc).where(Enrollment.student_code == code, Enrollment.status == "inscrito")
        return self.groups(ClassGroup.nrc.in_(mine))

    def student_classes(self, code: str) -> list[dict]:
        """Clases del aula virtual del alumno: inscrito, con tablón creado y con la invitación aceptada."""
        mine = select(Enrollment.nrc).where(
            Enrollment.student_code == code, Enrollment.status == "inscrito", Enrollment.lms_joined_at.is_not(None)
        )
        return self.groups(ClassGroup.nrc.in_(mine), ClassGroup.lms_opened_at.is_not(None))

    def taught_groups(self, code: str) -> list[dict]:
        """Clases del aula virtual del profesor: sus grupos con tablón creado."""
        return self.groups(ClassGroup.professor_code == code, ClassGroup.lms_opened_at.is_not(None))

    def assigned_groups(self, code: str) -> list[dict]:
        """Grupos que el profesor aceptó, tengan o no tablón (su horario)."""
        return self.groups(ClassGroup.professor_code == code, ClassGroup.assignment_status == "aceptada")

    def offering(self, course_key: str | None = None) -> list[dict]:
        """
        Oferta (`OfferedGroup`): grupos institucionales del calendario con sus
        lugares restantes (capacidad − inscritos activos; vista acad.vw_group_seats).
        """
        conditions = [ClassGroup.origin == "oferta"]
        if course_key:
            conditions.append(ClassGroup.course_key == course_key)
        groups = self.groups(*conditions)
        capacity = dict(self.db.execute(
            select(ClassGroup.nrc, ClassGroup.capacity).where(ClassGroup.nrc.in_([g["id"] for g in groups]))
        ).all())
        return [
            {
                "id": g["id"], "courseKey": g["courseKey"], "section": g["section"], "calendar": g["calendar"],
                "professorName": g["professorName"], "sessions": g["sessions"],
                "seats": max(0, capacity[g["id"]] - len(g["studentCodes"])),
            }
            for g in groups
        ]

    # ------------------------------------------------------------ aula virtual

    @staticmethod
    def task_json(t: Task) -> dict:
        """`Task` con sus adjuntos (plantillas primero, luego el material)."""
        attachments = sorted(t.attachments, key=lambda f: (f.kind != "plantilla", f.created_at, f.name))
        return {
            "id": str(t.id),
            "classId": t.nrc,
            "title": t.title,
            "description": t.description,
            "mode": t.mode,
            "category": t.category,
            "weight": t.weight,
            "dueAt": iso(t.due_at),
            "createdAt": iso(t.created_at),
            "attachments": [file_json(f) for f in attachments],
        }

    def tasks(self, nrcs: list[str]) -> list[dict]:
        """Actividades de los grupos, ordenadas por fecha límite."""
        if not nrcs:
            return []
        rows = self.db.scalars(
            select(Task).where(Task.nrc.in_(nrcs)).options(selectinload(Task.attachments)).order_by(Task.due_at, Task.id)
        )
        return [self.task_json(t) for t in rows]

    @staticmethod
    def submission_json(s: Submission) -> dict:
        """`Submission` (los campos sin valor se omiten)."""
        return _drop_none({
            "taskId": str(s.task_id),
            "studentCode": s.student_code,
            "files": [file_json(f) for f in sorted(s.files, key=lambda f: (f.created_at, f.name))],
            "comment": s.comment,
            "submittedAt": iso(s.submitted_at),
            "grade": s.grade,
            "feedback": s.feedback,
            "gradedAt": iso(s.graded_at),
        })

    def submissions(self, task_ids: list[str], student_code: str | None = None) -> list[dict]:
        """Entregas y calificaciones de las actividades (opcionalmente de un alumno)."""
        if not task_ids:
            return []
        conditions = [Submission.task_id.in_([int(t) for t in task_ids])]
        if student_code:
            conditions.append(Submission.student_code == student_code)
        rows = self.db.scalars(select(Submission).where(*conditions).options(selectinload(Submission.files)))
        return [self.submission_json(s) for s in rows]

    def announcements(self, nrc: str) -> list[dict]:
        """Avisos del tablón (`Announcement`), los más recientes primero."""
        rows = self.db.scalars(
            select(Announcement).where(Announcement.nrc == nrc).order_by(Announcement.created_at.desc(), Announcement.id.desc())
        )
        return [self.announcement_json(a) for a in rows]

    def announcement_json(self, a: Announcement) -> dict:
        """`Announcement`."""
        return {"id": str(a.id), "classId": a.nrc, "authorName": self.name(a.author_code), "body": a.body, "createdAt": iso(a.created_at)}

    # ------------------------------------------------------------ expediente

    def kardex(self, code: str) -> list[dict]:
        """Kardex del alumno (`KardexEntry[]`), en el orden en que se registró."""
        rows = self.db.scalars(select(KardexEntry).where(KardexEntry.student_code == code).order_by(KardexEntry.id))
        return [{"courseKey": k.course_key, "calendar": k.calendar, "grade": k.grade, "type": k.exam_type} for k in rows]

    def profile(self, code: str) -> dict | None:
        """Perfil escolar (`StudentProfile`), o None si no tiene expediente."""
        p = self.db.get(StudentProfile, code)
        if p is None:
            return None
        return {
            "code": p.code,
            "career": p.career.name,
            "careerKey": p.career_key,
            "admissionCalendar": p.admission_calendar,
            "currentSemester": p.current_semester,
            "status": p.status,
            "tutor": self.name(p.tutor_code) if p.tutor_code else "Sin tutor asignado",
        }

    # ------------------------------------------------------------ trámites

    @staticmethod
    def request_json(r: Request) -> dict:
        """`StudentRequest` con su detalle según el tipo y su historial en orden."""
        if r.document_details is not None:
            d = r.document_details
            details = {"type": r.type, "purpose": d.purpose, "copies": d.copies, "format": d.format}
        elif r.inquiry_details is not None:
            details = {"type": r.type, "option": r.inquiry_details.option, "message": r.inquiry_details.message}
        elif r.article_details is not None:
            a = r.article_details
            details = _drop_none({"type": r.type, "courses": a.courses, "message": a.message, "dictamen": a.dictamen})
        elif r.credential_details is not None:
            c = r.credential_details
            details = {"type": r.type, "photoFileId": str(c.photo_file_id), "signatureFileId": str(c.signature_file_id),
                       "idCardFileId": str(c.id_card_file_id)}
        else:
            e = r.enrollment_details
            details = {"type": r.type, "courseKey": e.course_key, "groupId": e.nrc, "reason": e.reason}
        events = sorted(r.events, key=lambda e: (e.at, e.id))
        return _drop_none({
            "id": r.id,
            "studentCode": r.student_code,
            "details": details,
            "status": r.status,
            "createdAt": iso(r.created_at),
            "history": [_drop_none({"status": e.status, "at": iso(e.at), "by": e.by_label, "note": e.note}) for e in events],
            # Extra del contrato: id del PDF emitido (constancia o kardex aprobado).
            "documentFileId": str(r.document_file_id) if r.document_file_id else None,
            # Solo los trámites con costo llevan referencia de pago.
            "paymentReference": payment_reference(r.student_code, r.id) if r.type in (*DOCUMENT_TYPES, "condonacion") else None,
        })

    def requests(self, *conditions) -> list[Request]:
        """Solicitudes (modelos) con su detalle e historial, las más recientes primero."""
        return list(self.db.scalars(
            select(Request).where(*conditions)
            .options(
                selectinload(Request.document_details), selectinload(Request.enrollment_details),
                selectinload(Request.inquiry_details), selectinload(Request.article_details), selectinload(Request.credential_details), selectinload(Request.events),
            )
            .order_by(Request.created_at.desc(), Request.id.desc())
        ))

    # ------------------------------------------------------------ casos

    def case_json(self, c: Case) -> dict:
        """`SchoolCase` con su bitácora en orden."""
        log = sorted(c.log, key=lambda e: (e.at, e.id))
        return {
            "id": c.id,
            "title": c.title,
            "category": c.topic.category,
            "topic": c.topic.name,
            "priority": c.priority,
            "status": c.status,
            "studentCode": c.student_code,
            "reportedBy": c.reported_by,
            "channel": c.channel,
            "description": c.description,
            "assigneeCode": c.assignee_code,
            "createdAt": iso(c.created_at),
            "updatedAt": iso(c.updated_at),
            "dueAt": iso(c.due_at),
            "resolution": c.resolution,
            "log": [{"kind": e.kind, "at": iso(e.at), "by": self.name(e.by_code), "text": e.text} for e in log],
        }

    def cases(self, *conditions) -> list[Case]:
        """Casos (modelos) con su tema y bitácora."""
        return list(self.db.scalars(
            select(Case).where(*conditions).options(selectinload(Case.topic), selectinload(Case.log))
        ))

    def topics(self, category: str) -> list[str]:
        """Temas habilitados de un área."""
        return list(self.db.scalars(
            select(CaseTopic.name).where(CaseTopic.category == category, CaseTopic.is_enabled).order_by(CaseTopic.id)
        ))


def next_folio(db: Session, prefix: str, year: int, digits: int) -> str:
    """Reserva el siguiente folio (TR-AAAA-NNNNN / CS-AAAA-NNNN) dentro de la transacción actual."""
    # El año es SMALLINT en la función: sin el CAST, PostgreSQL no la encuentra con un INTEGER.
    number = db.scalar(text("SELECT core.next_folio(:prefix, CAST(:year AS smallint))"), {"prefix": prefix, "year": year})
    return f"{prefix}-{year}-{number:0{digits}d}"
