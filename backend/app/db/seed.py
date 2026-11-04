"""
Seed de desarrollo: carga en PostgreSQL los mismos datos de prueba que usa el
frontend (frontend/src/mocks), en el orden de docs/PropuestaBASEDATOS.md §11.2.

Fuente: backend/db/seed/mock-data.json, exportado de los .ts reales del mock
con `node backend/db/seed/export-mocks.mjs` (así los IDs, entregas y
calificaciones coinciden exactamente con el frontend y su prueba E2E).

Uso (desde backend/, con DATABASE_URL definida):
    python -m app.db.seed           # siembra solo si la base está vacía (idempotente)
    python -m app.db.seed --reset   # borra TODOS los datos y vuelve a sembrar

Decisiones del seed (documentadas en PropuestaBASEDATOS.md §11.2):
  - Fechas: el JSON se generó con un "ahora" fijo (medianoche); aquí se recorren
    los días que haya hasta la medianoche de hoy en Guadalajara, así quedan
    relativas al día de siembra, igual que en el mock.
  - Contraseñas: hash Argon2id en formato PHC ($argon2id$...) con argon2-cffi.
  - Profesores sin cuenta: el mock solo tiene su nombre; reciben códigos
    300000001… (orden alfabético) y quedan sin contraseña.
  - Oferta: los grupos ofertados del mock (offering.ts) tienen NRC únicos y
    no repiten materia + sección de un grupo inscrito; si eso dejara de
    cumplirse, el seed se detiene con un error en lugar de inventar NRC.
  - IDs de archivos: UUID deterministas (uuid5) a partir del id del mock.
"""
from __future__ import annotations

import argparse
import json
import uuid
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from argon2 import PasswordHasher
from sqlalchemy import insert, select, text
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models import (
    Announcement,
    Area,
    Calendar,
    Career,
    Case,
    CaseEvent,
    CaseTopic,
    ClassGroup,
    ClassSession,
    Course,
    CoursePrerequisite,
    CurriculumItem,
    Enrollment,
    File,
    FolioCounter,
    KardexEntry,
    News,
    Request,
    RequestDocumentDetails,
    RequestEnrollmentDetails,
    RequestInquiryDetails,
    RequestEvent,
    RequestType,
    StudentProfile,
    Submission,
    SubmissionFile,
    Task,
    TaskAttachment,
    TuitionEvent,
    TuitionOrder,
    TuitionPeriod,
    User,
    UserRole,
)

#: Datos exportados del mock del frontend.
FIXTURE = Path(__file__).resolve().parents[2] / "db" / "seed" / "mock-data.json"
#: Zona horaria de las fechas del mock.
TZ = ZoneInfo("America/Mexico_City")
#: Espacio de nombres para generar UUID estables a partir de los ids del mock.
UUID_NAMESPACE = uuid.UUID("6f2b9c1e-4d3a-4f6b-9a2e-0c5d7e8f9a10")
#: Carrera piloto.
CAREER_KEY = "INCO"
#: Año de los folios del mock (TR-2026-…, CS-2026-…).
FOLIO_YEAR = 2026
#: Primer código para los profesores sin cuenta.
PROFESSOR_CODE_FROM = 300000001
#: Cupo de los grupos inscritos del mock (el mock no lo define).
DEFAULT_CAPACITY = 40

#: Áreas institucionales: (clave, nombre, tipo).
AREAS = (
    ("dep-computacion", "Departamento de Ciencias Computacionales", "departamento"),
    ("coordinacion-inco", "Coordinación de Ingeniería en Computación", "coordinacion"),
    ("control-escolar", "Control Escolar", "servicio"),
    ("tutorias", "Tutorías", "servicio"),
    ("comision-educacion", "Comisión de Educación del Consejo de Centro", "coordinacion"),
    ("comision-condonaciones", "Comisión de Condonaciones y Becas", "coordinacion"),
)
#: Área de cada `department` de las cuentas del mock (None = alumno: su
#: "departamento" es el nombre de la carrera).
DEPARTMENT_AREA = {
    "Ingeniería en Computación": None,
    "Departamento de Ciencias Computacionales": "dep-computacion",
    "Coordinación de Ingeniería en Computación": "coordinacion-inco",
    "Control Escolar": "control-escolar",
}
#: Área de cada trámite según el texto `area` del catálogo del frontend.
REQUEST_AREA = {
    "Control Escolar": "control-escolar", "Coordinación de carrera": "coordinacion-inco",
    "Comisión de Educación": "comision-educacion", "Comisión de Condonaciones": "comision-condonaciones",
}

#: Arancel oficial 2026 de licenciatura (escolar.udg.mx/aranceles-2026): matrícula y holograma.
TUITION_AMOUNT = 201
HOLOGRAM_AMOUNT = 39
#: Días entre la siembra y la fecha límite de pago.
TUITION_DAYS = 14
#: Estados de ejemplo de los compañeros: (estado, método, días de atraso; 0 = sin vencer).
TUITION_DEMO = (
    ("pagada", "tarjeta", 0), ("por-conciliar", "transferencia", 0), ("pagada", "banco", 0),
    ("pendiente", None, 5), ("pagada", "ventanilla", 0), ("pendiente", None, 0),
)

#: Tablas de la aplicación, para `--reset` (TRUNCATE ... CASCADE las vacía todas).
APP_TABLES = (
    "core.areas", "core.users", "core.user_roles", "core.auth_sessions", "core.login_attempts",
    "core.folio_counters", "core.grade_audit",
    "acad.careers", "acad.courses", "acad.curriculum", "acad.course_prerequisites", "acad.calendars",
    "acad.student_profiles", "acad.class_groups", "acad.class_sessions", "acad.enrollments",
    "acad.kardex_entries", "acad.group_proposals", "acad.registration_windows", "acad.window_releases",
    "acad.registration_turns", "core.notifications", "core.mails", "core.news",
    "lms.files", "lms.tasks", "lms.task_attachments", "lms.submissions", "lms.submission_files",
    "lms.announcements",
    "adm.request_types", "adm.requests", "adm.request_document_details",
    "adm.request_enrollment_details", "adm.request_inquiry_details", "adm.request_credential_details",
    "adm.request_events", "adm.case_topics", "adm.cases",
    "adm.case_events", "adm.request_article_details", "adm.student_status_events",
    "adm.tuition_periods", "adm.tuition_orders", "adm.tuition_events",
)
#: Tablas con ids explícitos en el seed: hay que avanzar su secuencia identity.
EXPLICIT_ID_TABLES = ("lms.tasks", "lms.announcements", "adm.case_topics", "core.areas")


class Seeder:
    """Convierte el JSON del mock en filas y las inserta en orden de llaves foráneas."""

    def __init__(self, session: Session, data: dict[str, Any]) -> None:
        self.s = session
        self.d = data
        # Desfase de fechas: de la medianoche de referencia a la medianoche de hoy.
        reference = datetime.fromisoformat(data["referenceNow"].replace("Z", "+00:00"))
        today = datetime.combine(datetime.now(TZ).date(), time(0), TZ)
        self.shift = timedelta(days=round((today - reference).total_seconds() / 86400))
        #: Momento base para registros sin fecha en el mock (inicio del curso).
        self.course_start = self.ts(data["referenceNow"]) - timedelta(days=40)
        self.area_ids: dict[str, int] = {}
        #: Nombre → código de todas las personas (profesores, administrativos, alumnos).
        self.code_by_name: dict[str, str] = {}
        #: NRC → código del profesor del grupo.
        self.professor_by_nrc: dict[str, str] = {}
        #: Id del mock ("204511-t1") → id entero de lms.tasks.
        self.task_ids: dict[str, int] = {}

    # ------------------------------------------------------------------ utilidades
    def ts(self, iso: str | None) -> datetime | None:
        """Fecha ISO del mock → datetime con zona, recorrida al día de siembra."""
        if iso is None:
            return None
        return datetime.fromisoformat(iso.replace("Z", "+00:00")) + self.shift

    def add(self, model: type, rows: list[dict[str, Any]]) -> None:
        """INSERT masivo de filas (claves = atributos del modelo)."""
        if rows:
            self.s.execute(insert(model), rows)

    @staticmethod
    def file_uuid(mock_id: str) -> uuid.UUID:
        """UUID estable para un archivo del mock (misma entrada → mismo UUID)."""
        return uuid.uuid5(UUID_NAMESPACE, mock_id)

    @staticmethod
    def clock(value: str) -> time:
        """'07:00' → time(7, 0)."""
        hours, minutes = value.split(":")
        return time(int(hours), int(minutes))

    # ------------------------------------------------------------------ 1. core
    def areas(self) -> None:
        """Áreas institucionales con ids fijos (1…4)."""
        self.add(Area, [{"id": i, "code": c, "name": n, "kind": k} for i, (c, n, k) in enumerate(AREAS, 1)])
        self.area_ids = {code: i for i, (code, _, _) in enumerate(AREAS, 1)}

    def users(self) -> None:
        """Cuentas de prueba (con hash), compañeros de grupo y profesores sin cuenta."""
        hasher = PasswordHasher()  # Argon2id con los parámetros recomendados por argon2-cffi
        users, roles = [], []
        for account in self.d["users"]:
            area = DEPARTMENT_AREA[account["department"]]
            users.append({
                "code": account["code"],
                "name": account["name"],
                "email": account["email"],
                "alt_email": account.get("altEmail"),
                "home_phone": account.get("homePhone"),
                "mobile_phone": account.get("mobilePhone"),
                "password_hash": hasher.hash(account["password"]),
                "area_id": self.area_ids[area] if area else None,
            })
            # El primer rol del mock es el principal (su dashboard al entrar).
            roles += [
                {"user_code": account["code"], "role": role, "is_primary": i == 0}
                for i, role in enumerate(account["roles"])
            ]
            self.code_by_name[account["name"]] = account["code"]

        for mate in self.d["classmates"]:
            users.append({"code": mate["code"], "name": mate["name"]})
            roles.append({"user_code": mate["code"], "role": "alumno", "is_primary": True})
            self.code_by_name[mate["name"]] = mate["code"]

        # Profesores que en el mock solo tienen nombre (grupos y oferta).
        names = {g["professorName"] for g in self.d["classGroups"] if not g["professorCode"]}
        names |= {o["professorName"] for o in self.d["offering"]}
        for i, name in enumerate(sorted(names)):
            code = str(PROFESSOR_CODE_FROM + i)
            users.append({"code": code, "name": name, "area_id": self.area_ids["dep-computacion"]})
            roles.append({"user_code": code, "role": "profesor", "is_primary": True})
            self.code_by_name[name] = code

        self.add(User, users)
        self.add(UserRole, roles)

    # ------------------------------------------------------------------ 2. acad
    def curriculum(self) -> None:
        """Carrera, calendarios, materias, malla y prerrequisitos."""
        self.add(Career, [{
            "key": CAREER_KEY,
            "name": "Ingeniería en Computación",
            "total_credits": self.d["totalRequiredCredits"],
            "coordination_area_id": self.area_ids["coordinacion-inco"],
        }])

        # Calendarios del kardex, de ingreso y el actual. A: ene-jun, B: ago-dic.
        codes = {e["calendar"] for entries in self.d["kardex"].values() for e in entries}
        codes |= {p["admissionCalendar"] for p in self.d["studentProfiles"]} | {self.d["currentCalendar"]}
        calendars = []
        for code in sorted(codes):
            year, half = int(code[:4]), code[4]
            starts, ends = ((date(year, 1, 15), date(year, 6, 30)) if half == "A"
                            else (date(year, 8, 15), date(year, 12, 15)))
            calendars.append({"code": code, "starts_on": starts, "ends_on": ends,
                              "is_current": code == self.d["currentCalendar"]})
        self.add(Calendar, calendars)

        courses = self.d["curriculum"]
        self.add(Course, [{"key": c["key"], "name": c["name"], "credits": c["credits"]} for c in courses])
        self.add(CurriculumItem, [
            {"career_key": CAREER_KEY, "course_key": c["key"], "semester": c["semester"], "area": c["area"]}
            for c in courses
        ])
        self.add(CoursePrerequisite, [
            {"course_key": c["key"], "prerequisite_key": p} for c in courses for p in c["prerequisites"]
        ])

    def students(self) -> None:
        """Perfiles escolares y kardex de los alumnos con cuenta."""
        self.add(StudentProfile, [{
            "code": p["code"],
            "career_key": p["careerKey"],
            "admission_calendar": p["admissionCalendar"],
            "current_semester": p["currentSemester"],
            "status": p["status"],
            "tutor_code": self.code_by_name.get(p["tutor"]),
        } for p in self.d["studentProfiles"]])
        self.add(KardexEntry, [
            {"student_code": code, "course_key": e["courseKey"], "calendar": e["calendar"],
             "grade": e["grade"], "exam_type": e["type"]}
            for code, entries in self.d["kardex"].items() for e in entries
        ])

    def groups(self) -> None:
        """Grupos inscritos del mock (con alumnos) y la oferta del calendario."""
        groups, sessions, enrollments = [], [], []

        def add_group(nrc: str, src: dict[str, Any], professor: str, capacity: int,
                      color: str = "blue", description: str = "") -> None:
            groups.append({
                "nrc": nrc, "course_key": src["courseKey"], "section": src["section"],
                "calendar": src["calendar"], "career_key": CAREER_KEY, "professor_code": professor,
                "capacity": capacity, "origin": "oferta", "lms_color": color,
                "lms_description": description, "created_at": self.course_start,
                # Grupos que ya funcionan desde el inicio del calendario: aceptados y con aula.
                "assignment_status": "aceptada", "lms_opened_at": self.course_start,
            })
            sessions.extend(
                {"nrc": nrc, "weekday": s["day"], "start_time": self.clock(s["start"]),
                 "end_time": self.clock(s["end"]), "room": s["room"]}
                for s in src["sessions"]
            )
            self.professor_by_nrc[nrc] = professor

        # Grupos con lista de alumnos (las clases del aula virtual).
        for g in self.d["classGroups"]:
            professor = g["professorCode"] or self.code_by_name[g["professorName"]]
            add_group(g["id"], g, professor, DEFAULT_CAPACITY, g["lms"]["color"], g["lms"]["description"])
            enrollments.extend(
                {"nrc": g["id"], "student_code": code, "source": "inscripcion", "enrolled_at": self.course_start,
                 "lms_joined_at": self.course_start}
                for code in g["studentCodes"]
            )

        # Oferta: sin alumnos; el cupo del mock son los lugares disponibles.
        taken_nrcs = {g["id"] for g in self.d["classGroups"]}
        taken_sections = {(g["courseKey"], g["section"]) for g in self.d["classGroups"]}
        for o in self.d["offering"]:
            # La base exige NRC único y materia + sección única: un mock que lo
            # rompa es un error de datos que hay que corregir en offering.ts.
            if o["id"] in taken_nrcs or (o["courseKey"], o["section"]) in taken_sections:
                raise ValueError(f"Oferta del mock inválida: {o['courseKey']} {o['section']} NRC {o['id']} repetido.")
            taken_nrcs.add(o["id"])
            taken_sections.add((o["courseKey"], o["section"]))
            add_group(o["id"], o, self.code_by_name[o["professorName"]], o["seats"])

        self.add(ClassGroup, groups)
        self.add(ClassSession, sessions)
        self.add(Enrollment, enrollments)

    # ------------------------------------------------------------------ 3. lms
    def lms(self) -> None:
        """Plantillas, actividades, material, entregas (con sus archivos) y avisos."""
        templates = {t["id"]: t for t in self.d["templates"]}
        self.add(File, [{
            "id": self.file_uuid(t["id"]), "name": t["name"], "size_bytes": t["size"],
            "mime_type": t["mimeType"], "storage_key": f"plantillas/{t['name']}",
            "sha256": bytes.fromhex(t["sha256"]), "kind": "plantilla", "created_at": self.course_start,
        } for t in templates.values()])

        tasks, attachments = [], []
        for i, t in enumerate(self.d["tasks"], 1):
            self.task_ids[t["id"]] = i
            tasks.append({
                "id": i, "nrc": t["classId"], "title": t["title"], "description": t["description"],
                "mode": t["mode"], "category": t["category"], "weight": t["weight"],
                "due_at": self.ts(t["dueAt"]), "created_by": self.professor_by_nrc[t["classId"]],
                "created_at": self.ts(t["createdAt"]), "updated_at": self.ts(t["createdAt"]),
            })
            attachments += [{"task_id": i, "file_id": self.file_uuid(a["id"])} for a in t["attachments"]]
        self.add(Task, tasks)
        self.add(TaskAttachment, attachments)

        files, submissions, links = [], [], []
        nrc_by_task = {t["id"]: t["classId"] for t in self.d["tasks"]}
        for sub in self.d["submissions"]:
            task_id = self.task_ids[sub["taskId"]]
            nrc = nrc_by_task[sub["taskId"]]
            graded = sub.get("grade") is not None
            submissions.append({
                "task_id": task_id, "student_code": sub["studentCode"], "comment": sub.get("comment"),
                "submitted_at": self.ts(sub.get("submittedAt")), "grade": sub.get("grade"),
                "feedback": sub.get("feedback"), "graded_at": self.ts(sub.get("gradedAt")),
                "graded_by": self.professor_by_nrc[nrc] if graded else None,
            })
            # El mock solo guarda metadatos de estos archivos (su descarga da 404);
            # aquí tampoco hay contenido en el almacenamiento.
            for f in sub["files"]:
                file_id = self.file_uuid(f["id"])
                files.append({
                    "id": file_id, "name": f["name"], "size_bytes": f["size"], "mime_type": f["mimeType"],
                    "storage_key": f"entregas/{nrc}/{task_id}/{sub['studentCode']}/{file_id}",
                    "kind": "entrega", "owner_code": sub["studentCode"], "nrc": nrc,
                    "created_at": self.ts(sub["submittedAt"]),
                })
                links.append({"task_id": task_id, "student_code": sub["studentCode"], "file_id": file_id})
        self.add(File, files)
        self.add(Submission, submissions)
        self.add(SubmissionFile, links)

        self.add(Announcement, [{
            "id": i, "nrc": a["classId"], "author_code": self.professor_by_nrc[a["classId"]],
            "body": a["body"], "created_at": self.ts(a["createdAt"]),
        } for i, a in enumerate(self.d["announcements"], 1)])

    # ------------------------------------------------------------------ 4. adm
    def requests(self) -> None:
        """Catálogo de trámites, solicitudes con su detalle y su línea de tiempo."""
        self.add(RequestType, [{
            "type": t["type"], "category": t["category"], "title": t["title"], "description": t["description"], "cost": t["cost"],
            "processing_days": t["processingDays"], "area_id": self.area_ids[REQUEST_AREA[t["area"]]],
        } for t in self.d["requestTypes"]])

        category = {t["type"]: t["category"] for t in self.d["requestTypes"]}
        requests, documents, inquiries, moves, events = [], [], [], [], []
        for r in self.d["requests"]:
            details = r["details"]
            requests.append({
                "id": r["id"], "student_code": r["studentCode"], "type": details["type"],
                "status": r["status"], "created_at": self.ts(r["createdAt"]),
                "updated_at": self.ts(r["history"][-1]["at"]),
            })
            # El detalle va en la tabla de su categoría (el mock no trae credenciales: llevan archivos).
            if category[details["type"]] == "documento":
                documents.append({
                    "request_id": r["id"], "purpose": details["purpose"], "copies": details["copies"], "format": details["format"],
                })
            elif category[details["type"]] == "aclaracion":
                inquiries.append({"request_id": r["id"], "option": details["option"], "message": details["message"]})
            else:
                moves.append({
                    "request_id": r["id"], "course_key": details["courseKey"],
                    "nrc": details["groupId"], "reason": details["reason"],
                })
            # by_label es lo que ve el alumno; by_code solo si es una persona conocida.
            events += [{
                "request_id": r["id"], "status": e["status"], "at": self.ts(e["at"]),
                "by_code": self.code_by_name.get(e["by"]), "by_label": e["by"], "note": e.get("note"),
            } for e in r["history"]]
        self.add(Request, requests)
        self.add(RequestDocumentDetails, documents)
        self.add(RequestInquiryDetails, inquiries)
        self.add(RequestEnrollmentDetails, moves)
        self.add(RequestEvent, events)

    def cases(self) -> None:
        """Temas por área, casos y su bitácora."""
        topics = self.d["caseTopics"]
        self.add(CaseTopic, [{"id": i, "category": t["category"], "name": t["name"]} for i, t in enumerate(topics, 1)])
        topic_ids = {(t["category"], t["name"]): i for i, t in enumerate(topics, 1)}

        cases, events = [], []
        for c in self.d["cases"]:
            cases.append({
                "id": c["id"], "title": c["title"], "topic_id": topic_ids[(c["category"], c["topic"])],
                "priority": c["priority"], "status": c["status"], "student_code": c["studentCode"],
                "reported_by": c["reportedBy"], "channel": c["channel"], "description": c["description"],
                "assignee_code": c["assigneeCode"],
                # Quien registró el caso es el autor del primer registro de la bitácora.
                "created_by": self.code_by_name[c["log"][0]["by"]],
                "created_at": self.ts(c["createdAt"]), "updated_at": self.ts(c["updatedAt"]),
                "due_at": self.ts(c["dueAt"]), "resolution": c["resolution"],
            })
            events += [{
                "case_id": c["id"], "kind": e["kind"], "at": self.ts(e["at"]),
                "by_code": self.code_by_name[e["by"]], "text": e["text"],
            } for e in c["log"]]
        self.add(Case, cases)
        self.add(CaseEvent, events)

    def tuition(self) -> None:
        """
        Colegiatura del calendario en curso con el arancel oficial 2026: las
        cuentas de prueba quedan por pagar y sus compañeros en estados variados,
        para que el panel del administrativo muestre cada caso.
        """
        today = datetime.now(TZ).date()
        due = today + timedelta(days=TUITION_DAYS)
        calendar = self.d["currentCalendar"]
        self.add(TuitionPeriod, [{"calendar": calendar, "tuition_amount": TUITION_AMOUNT, "hologram_amount": HOLOGRAM_AMOUNT, "due_on": due}])
        accounts = [p["code"] for p in self.d["studentProfiles"]]
        codes = accounts + [c["code"] for c in self.d["classmates"]]
        paid_at = datetime.combine(today - timedelta(days=5), time(11), TZ)
        orders, events = [], []
        for number, code in enumerate(codes, 1):
            folio = f"OP-{FOLIO_YEAR}-{number:05d}"
            status, method, days_late = ("pendiente", None, 0) if code in accounts else TUITION_DEMO[number % len(TUITION_DEMO)]
            orders.append({
                "id": folio, "student_code": code, "calendar": calendar, "tuition_amount": TUITION_AMOUNT,
                "hologram_amount": HOLOGRAM_AMOUNT, "due_on": today - timedelta(days=days_late) if days_late else due,
                "status": status, "method": method, "paid_at": paid_at if status == "pagada" else None,
                "paid_amount": TUITION_AMOUNT + HOLOGRAM_AMOUNT if status == "pagada" else 0,
                "reported_amount": TUITION_AMOUNT + HOLOGRAM_AMOUNT if status == "por-conciliar" else None,
            })
            events.append({"order_id": folio, "title": "Orden emitida", "by_label": "Control Escolar", "note": None})
        self.add(TuitionOrder, orders)
        self.add(TuitionEvent, events)
        self.next_order = len(codes) + 1

    def news(self) -> None:
        """Noticias públicas del carrusel del inicio de sesión."""
        self.add(News, self.d["news"])

    def counters(self) -> None:
        """Siguientes folios del mock y secuencias de los ids explícitos."""
        self.add(FolioCounter, [
            {"prefix": "TR", "year": FOLIO_YEAR, "next_value": self.d["nextRequestNumber"]},
            {"prefix": "CS", "year": FOLIO_YEAR, "next_value": self.d["nextCaseNumber"]},
            {"prefix": "OP", "year": FOLIO_YEAR, "next_value": self.next_order},
        ])
        # Las columnas identity no avanzan con ids explícitos: se ajustan al máximo.
        for table in EXPLICIT_ID_TABLES:
            self.s.execute(text(
                f"SELECT setval(pg_get_serial_sequence('{table}', 'id'), (SELECT max(id) FROM {table}))"
            ))

    def run(self) -> None:
        """Siembra todo en orden de dependencias (§11.2 del diseño)."""
        self.areas()
        self.users()
        self.curriculum()
        self.students()
        self.groups()
        self.lms()
        self.requests()
        self.cases()
        self.tuition()
        self.news()
        self.counters()


def truncate_all(session: Session) -> None:
    """Vacía todas las tablas de la aplicación y reinicia identidades y NRC."""
    session.execute(text(f"TRUNCATE {', '.join(APP_TABLES)} RESTART IDENTITY CASCADE"))
    session.execute(text("ALTER SEQUENCE acad.nrc_seq RESTART WITH 209001"))


def main() -> None:
    """Punto de entrada: `python -m app.db.seed [--reset]`."""
    parser = argparse.ArgumentParser(description="Carga los datos de prueba del mock en PostgreSQL.")
    parser.add_argument("--reset", action="store_true", help="borra todos los datos antes de sembrar")
    seed(parser.parse_args().reset)


def seed(reset: bool = False) -> None:
    """Siembra la base; sin `reset` no hace nada si ya hay usuarios (lo usa también el arranque en Vercel)."""
    data = json.loads(FIXTURE.read_text(encoding="utf-8"))
    # Una sola transacción: o se siembra todo o nada.
    with SessionLocal.begin() as session:
        if reset:
            truncate_all(session)
        elif session.scalar(select(User.code).limit(1)) is not None:
            print("Seed: la base ya tiene datos; no se hizo nada (usa --reset para volver a sembrar).")
            return
        # Los datos de prueba no deben llenar la bitácora de calificaciones.
        session.execute(text("SET LOCAL app.skip_grade_audit = 'on'"))
        seeder = Seeder(session, data)
        seeder.run()

    print(f"Seed: datos cargados (fechas recorridas {seeder.shift.days} días).")


if __name__ == "__main__":
    main()
