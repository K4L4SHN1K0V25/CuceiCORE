"""
Portal administrativo (`/admin/*`, docs/PropuestaBACKEND.md §6.6). Ve todas
las solicitudes y todos los casos, sin filtro por área.
"""
from fastapi import APIRouter

from app.core.deps import DB, Admin
from app.schemas.bodies import CreateCaseBody, NoteBody, ResolveBody, UpdateCaseBody
from app.services import admin
from app.services.data import Data

router = APIRouter(prefix="/admin", tags=["administrativo"])


@router.get("/requests")
def requests(_: Admin, db: DB, status: str | None = None, type: str | None = None, q: str | None = None,
             studentCode: str | None = None, category: str | None = None):
    """`AdminRequestView[]`, las más recientes primero."""
    return admin.requests(Data(db), status, type, q, studentCode, category)


# Va antes de /requests/{request_id} para que "stats" no se tome como folio.
@router.get("/requests/stats")
def request_stats(_: Admin, db: DB):
    """`RequestTypeStats[]`."""
    return admin.request_stats(Data(db))


@router.get("/requests/{request_id}")
def request_detail(request_id: str, _: Admin, db: DB):
    """`AdminRequestView` + `enrollmentCheck`."""
    return admin.request_detail(Data(db), request_id)


@router.post("/requests/{request_id}/take")
def take(request_id: str, user: Admin, db: DB):
    """De "enviada" a "en revisión"."""
    return admin.take(db, user, request_id)


@router.post("/requests/{request_id}/resolve")
def resolve(request_id: str, body: ResolveBody, user: Admin, db: DB):
    """Aprueba o rechaza; en altas y bajas aplica el movimiento; en documentos emite el PDF."""
    body.check()
    return admin.resolve(db, user, request_id, body.decision, body.note)


@router.get("/students/{student_code}/snapshot")
def snapshot(student_code: str, _: Admin, db: DB):
    """`StudentSnapshot`."""
    return admin.snapshot(Data(db), student_code)


@router.get("/risk-alerts")
def risk_alerts(_: Admin, db: DB):
    """`RiskAlert[]`."""
    return admin.risk_alerts(Data(db))


@router.get("/cases")
def cases(_: Admin, db: DB, status: str | None = None, category: str | None = None,
          assigneeCode: str | None = None, studentCode: str | None = None, q: str | None = None):
    """`AdminCaseView[]` en orden de atención."""
    return admin.cases(Data(db), status, category, assigneeCode, studentCode, q)


@router.post("/cases", status_code=201)
def create_case(body: CreateCaseBody, user: Admin, db: DB):
    """Registra un caso; responde el `SchoolCase` creado."""
    return admin.create_case(db, user, body.model_dump())


@router.get("/cases/{case_id}")
def case_detail(case_id: str, _: Admin, db: DB):
    """`AdminCaseView`."""
    return admin.case_detail(Data(db), case_id)


@router.patch("/cases/{case_id}")
def update_case(case_id: str, body: UpdateCaseBody, user: Admin, db: DB):
    """`{ case, changes }`."""
    body.check()
    return admin.update_case(db, user, case_id, body.model_dump())


@router.post("/cases/{case_id}/notes")
def add_note(case_id: str, body: NoteBody, user: Admin, db: DB):
    """Agrega una nota a la bitácora."""
    return admin.add_note(db, user, case_id, body.body)


@router.get("/activity")
def activity(_: Admin, db: DB, limit: int = 8):
    """`ActivityItem[]`."""
    return admin.activity(Data(db), max(1, min(limit, 100)))
