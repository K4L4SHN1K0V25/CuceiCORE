"""
Portal del alumno (`/me/*`, docs/PropuestaBACKEND.md §6.4). Todo se resuelve
con el código del token; nunca con un código que venga en la petición.
"""
from fastapi import APIRouter, Body, Request, Response

from app.api.catalog import file_response
from app.core import storage
from app.core.deps import DB, Alumno
from app.core.errors import ApiError
from app.models import File
from app.schemas.bodies import DocumentBatchBody, RegisterBody, TutorMessageBody, parse_request_details
from app.services import documents, offer, student
from app.services.data import Data

router = APIRouter(prefix="/me", tags=["alumno"])


async def read_uploads(request: Request, field: str = "files") -> tuple[dict, list[tuple[str, str, bytes]]]:
    """
    Lee un formulario multipart: devuelve el formulario y los archivos de
    `field` como (nombre, tipo MIME, contenido), sin las entradas vacías que
    manda el navegador cuando no se elige archivo.
    """
    form = await request.form()
    uploads = []
    for item in form.getlist(field):
        if hasattr(item, "read") and item.filename:
            content = await item.read()
            if content:
                uploads.append((item.filename, item.content_type or "", content))
    return form, uploads


@router.get("/profile")
def profile(user: Alumno, db: DB):
    """`StudentProfile` (404 si el alumno no tiene expediente)."""
    found = Data(db).profile(user.code)
    if found is None:
        raise ApiError(404, "No hay expediente escolar para este alumno.")
    return found


@router.get("/kardex")
def kardex(user: Alumno, db: DB):
    """`KardexView`: kardex agrupado por calendario con promedios y créditos."""
    return student.kardex_view(Data(db), user.code)


@router.get("/curriculum")
def curriculum(user: Alumno, db: DB):
    """Malla por semestre con el estado de cada materia."""
    return student.curriculum_view(Data(db), user.code)


@router.get("/classes")
def classes(user: Alumno, db: DB):
    """`StudentClassView[]`."""
    return student.classes(Data(db), user.code)


@router.get("/classes/{class_id}")
def class_detail(class_id: str, user: Alumno, db: DB):
    """Aula del grupo: resumen, tareas, avisos y tamaño del grupo."""
    return student.class_detail(Data(db), user.code, class_id)


@router.get("/tasks")
def tasks(user: Alumno, db: DB):
    """`StudentTaskView[]` de todas sus clases."""
    return student.tasks(Data(db), user.code)


@router.get("/classes/{class_id}/tasks/{task_id}")
def task(class_id: str, task_id: str, user: Alumno, db: DB):
    """`StudentTaskView`."""
    return student.task_detail(Data(db), user.code, class_id, task_id)


@router.get("/schedule")
def schedule(user: Alumno, db: DB):
    """`ScheduleEntry[]`."""
    data = Data(db)
    return student.schedule(data, data.student_groups(user.code))


@router.post("/classes/{class_id}/tasks/{task_id}/submission", status_code=201)
async def submit(class_id: str, task_id: str, request: Request, user: Alumno, db: DB):
    """Entrega (multipart: `files` 1-5 archivos, 5 MB en total; `comment` opcional)."""
    form, uploads = await read_uploads(request)
    return student.submit(db, user, class_id, task_id, str(form.get("comment") or ""), uploads)


@router.delete("/classes/{class_id}/tasks/{task_id}/submission", status_code=204)
def unsubmit(class_id: str, task_id: str, user: Alumno, db: DB) -> Response:
    """Anula una entrega sin calificar."""
    student.unsubmit(db, user, class_id, task_id)
    return Response(status_code=204)


@router.get("/requests")
def requests(user: Alumno, db: DB):
    """`StudentRequest[]`, las más recientes primero."""
    return student.requests(Data(db), user.code)


@router.get("/requests/{request_id}")
def request_detail(request_id: str, user: Alumno, db: DB):
    """`StudentRequest` (404 si es de otra persona)."""
    return Data.request_json(student.own_request(Data(db), user.code, request_id))


@router.post("/requests", status_code=201)
def create_request(user: Alumno, db: DB, body: dict = Body(...)):
    """Crea una solicitud (`RequestDetails`, unión por `type`)."""
    return student.create_request(db, user, parse_request_details(body))


@router.post("/requests/documents", status_code=201)
def create_documents(body: DocumentBatchBody, user: Alumno, db: DB):
    """Varios documentos a la vez (una solicitud por documento): `StudentRequest[]`."""
    return student.create_documents(db, user, body.model_dump())


@router.post("/requests/credential", status_code=201)
async def create_credential(request: Request, user: Alumno, db: DB):
    """Credencial (multipart: `photo`, `signature` e `idCard`, un archivo cada uno)."""
    uploads = {}
    for field in student.CREDENTIAL_FILES:
        _, files = await read_uploads(request, field)
        if files:
            uploads[field] = files[0]
    return student.create_credential(db, user, uploads)


@router.post("/requests/{request_id}/cancel")
def cancel_request(request_id: str, user: Alumno, db: DB):
    """Cancela una solicitud "enviada"."""
    return student.cancel_request(db, user, request_id)


@router.get("/requests/{request_id}/document")
def document(request_id: str, user: Alumno, db: DB) -> Response:
    """PDF oficial de una constancia o kardex aprobado (404 en cualquier otro caso)."""
    request = student.own_request(Data(db), user.code, request_id)
    f = db.get(File, request.document_file_id) if request.document_file_id else None
    content = storage.read(f.storage_key) if f is not None else None
    if request.status != "aprobada" or content is None:
        raise ApiError(404, "El documento no existe.")
    return file_response(f, content)


@router.get("/requests/{request_id}/receipt")
def receipt(request_id: str, user: Alumno, db: DB) -> Response:
    """Comprobante de trámite en PDF (se genera al vuelo con el estado actual)."""
    data = Data(db)
    as_json = Data.request_json(student.own_request(data, user.code, request_id))
    pdf = documents.render_pdf(documents.receipt_lines(data, as_json))
    return Response(pdf, media_type="application/pdf", headers={
        "Content-Disposition": f'attachment; filename="comprobante-{request_id}.pdf"',
        "Cache-Control": "private, no-store",
    })


@router.get("/tutor")
def tutor(user: Alumno, db: DB):
    """`TutorView`: tutor asignado, temas y mensajes enviados con sus respuestas."""
    return student.tutor(Data(db), user.code)


@router.post("/tutor/messages", status_code=201)
def tutor_message(body: TutorMessageBody, user: Alumno, db: DB):
    """Envía un mensaje al tutor (se registra como caso de tutorías): `{ id }`."""
    return student.send_tutor_message(db, user, body.model_dump())


@router.get("/enrollment-options/alta")
def alta_options(user: Alumno, db: DB):
    """Materias disponibles para alta con sus grupos, cupo y traslapes."""
    return student.alta_options(Data(db), user.code)


@router.get("/enrollment-options/baja")
def baja_options(user: Alumno, db: DB):
    """Grupos inscritos."""
    return student.baja_options(Data(db), user.code)



# ============================================================ Registro de materias (Fase 10)


@router.get("/registration")
def registration(user: Alumno, db: DB):
    """`RegistrationView`: periodo, turno, si puede agendar y la oferta con lugares y choques."""
    return offer.registration(db, Data(db), user.code)


@router.post("/registration")
def register(body: RegisterBody, user: Alumno, db: DB):
    """Agenda los grupos elegidos (todo o nada)."""
    return offer.register(db, user, body.group_ids)


@router.delete("/registration/{nrc}")
def unregister(nrc: str, user: Alumno, db: DB):
    """Suelta un grupo agendado mientras el periodo siga abierto."""
    return offer.unregister(db, user, nrc)


@router.get("/invitations")
def invitations(user: Alumno, db: DB):
    """`ClassInvitation[]`: aulas abiertas a las que aún no se une."""
    return offer.invitations(db, Data(db), user.code)


@router.post("/invitations/{nrc}/accept", status_code=204)
def accept_invitation(nrc: str, user: Alumno, db: DB) -> Response:
    """Acepta la invitación: la clase aparece en Mis clases."""
    offer.accept_invitation(db, user, nrc)
    return Response(status_code=204)
