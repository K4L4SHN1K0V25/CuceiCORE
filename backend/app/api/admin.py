"""
Portal administrativo (`/admin/*`, docs/PropuestaBACKEND.md §6.6). Ve todas
las solicitudes y todos los casos, sin filtro por área.
"""
from fastapi import APIRouter, Response

from app.core.deps import DB, Admin
from app.schemas.bodies import (
    CreateCaseBody,
    GroupBatchBody,
    GroupBody,
    NewsBody,
    NewsPublishBody,
    NoteBody,
    ProposalDecisionBody,
    ResolveBody,
    StandingChangeBody,
    TuitionActionBody,
    TuitionPeriodBody,
    TurnsBody,
    UpdateCaseBody,
    WindowBody,
)
from app.services import admin, news, offer, standing, tuition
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


# ============================================================ Situación escolar y colegiatura (Fase 11)


@router.get("/standing")
def standing_list(_: Admin, db: DB):
    """`StandingRow[]`: alumnos que adeudan materias o no están activos."""
    return standing.admin_list(Data(db))


@router.post("/standing/{student_code}")
def change_standing(student_code: str, body: StandingChangeBody, user: Admin, db: DB):
    """Cambia directamente la situación de un alumno, con motivo."""
    return standing.change_status(db, user, student_code, body.status, body.note)


@router.get("/tuition")
def tuition_view(_: Admin, db: DB, status: str | None = None, q: str | None = None):
    """`AdminTuitionView`: configuración, totales y órdenes del calendario."""
    return tuition.admin_view(Data(db), status, q)


@router.put("/tuition/period", status_code=204)
def save_tuition_period(body: TuitionPeriodBody, user: Admin, db: DB) -> Response:
    """Guarda importes y fecha límite; las órdenes sin pagar los toman."""
    tuition.save_period(db, user, body.model_dump())
    return Response(status_code=204)


@router.post("/tuition/generate")
def generate_tuition(user: Admin, db: DB):
    """Emite la orden de cada alumno que aún no la tiene: `{ created }`."""
    return tuition.generate(db, user)


@router.post("/tuition/orders/{order_id}/action")
def tuition_action(order_id: str, body: TuitionActionBody, user: Admin, db: DB):
    """Concilia, rechaza, prorroga o condona una orden."""
    return tuition.act(db, user, order_id, body.model_dump())


# ============================================================ Noticias del inicio de sesión


@router.get("/news")
def news_list(_: Admin, db: DB):
    """`NewsItem[]`, incluidas las ocultas."""
    return news.all_news(db)


@router.post("/news", status_code=201)
def create_news(body: NewsBody, _: Admin, db: DB):
    """Publica una noticia."""
    return news.create(db, body.model_dump(by_alias=False))


@router.patch("/news/{news_id}")
def publish_news(news_id: int, body: NewsPublishBody, _: Admin, db: DB):
    """Oculta una noticia o la vuelve a publicar."""
    return news.set_published(db, news_id, body.is_published)


@router.delete("/news/{news_id}", status_code=204)
def delete_news(news_id: int, _: Admin, db: DB) -> Response:
    """Borra una noticia."""
    news.delete(db, news_id)
    return Response(status_code=204)


# ============================================================ Oferta académica (Fase 10)


@router.get("/groups")
def groups(_: Admin, db: DB):
    """`AdminGroupView[]`: oferta del calendario con profesor, cupo, lugares y propuestas."""
    return offer.admin_groups(db, Data(db))


@router.get("/professors")
def professors(_: Admin, db: DB):
    """`ProfessorOption[]` para asignar grupos."""
    return offer.professors(db)


@router.post("/groups", status_code=201)
def create_groups(body: GroupBatchBody, user: Admin, db: DB):
    """Crea uno o varios grupos (todo o nada) y avisa a cada profesor."""
    return offer.create_groups(db, user, body.model_dump()["groups"])


@router.put("/groups/{nrc}")
def update_group(nrc: str, body: GroupBody, user: Admin, db: DB):
    """Edita sección, cupo, profesor u horario de un grupo."""
    return offer.update_group(db, user, nrc, body.model_dump())


@router.delete("/groups/{nrc}", status_code=204)
def delete_group(nrc: str, _: Admin, db: DB) -> Response:
    """Borra un grupo sin alumnos ni actividades."""
    offer.delete_group(db, nrc)
    return Response(status_code=204)


@router.post("/groups/{nrc}/proposal")
def resolve_proposal(nrc: str, body: ProposalDecisionBody, user: Admin, db: DB):
    """Acepta o rechaza el horario que propuso el profesor."""
    body.check()
    return offer.resolve_proposal(db, user, nrc, body.decision, body.response)


@router.get("/registration")
def registration(_: Admin, db: DB):
    """`AdminRegistrationView`: periodos de registro y turnos."""
    return offer.registration_admin(db, Data(db))


@router.post("/registration/windows", status_code=201)
def create_window(body: WindowBody, user: Admin, db: DB):
    """Programa un periodo de registro con los lugares que libera."""
    return offer.save_window(db, user, body.model_dump())


@router.put("/registration/windows/{window_id}")
def update_window(window_id: str, body: WindowBody, user: Admin, db: DB):
    """Edita un periodo que aún no cierra."""
    return offer.save_window(db, user, body.model_dump(), window_id)


@router.delete("/registration/windows/{window_id}", status_code=204)
def delete_window(window_id: str, _: Admin, db: DB) -> Response:
    """Borra un periodo que aún no abre."""
    offer.delete_window(db, window_id)
    return Response(status_code=204)


@router.post("/registration/windows/{window_id}/close")
def close_window(window_id: str, _: Admin, db: DB):
    """Cierra ahora un periodo abierto."""
    return offer.close_window(db, window_id)


@router.post("/registration/turns")
def generate_turns(body: TurnsBody, user: Admin, db: DB):
    """Genera los turnos: por promedio y, sin promedio, por rifa."""
    return offer.generate_turns(db, user, body.starts_at, body.batch_size, body.interval_minutes, body.reshuffle)
