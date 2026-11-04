"""
Correo interno (`/mail/*`, todos los roles). Todo se resuelve con el código del
token: nadie puede leer ni descargar un correo del que no sea remitente o destinatario.

  GET  /mail?folder=inbox|sent      recibidos o enviados
  GET  /mail/people                 personas a las que se puede escribir
  POST /mail                        envía (multipart: `to` repetido, `subject`, `body`, `files`)
  GET  /mail/{id}                   correo completo
  POST /mail/{id}/read              marca como leído
  GET  /mail/{id}/files/{index}     descarga un adjunto
"""
import mimetypes
from typing import Literal

from fastapi import APIRouter, Request, Response

from app.api.catalog import file_response
from app.api.me import read_uploads
from app.core.deps import DB, CurrentUser
from app.models import File
from app.services import mail

router = APIRouter(prefix="/mail", tags=["correo"])


@router.get("")
def folder(user: CurrentUser, db: DB, folder: Literal["inbox", "sent"] = "inbox"):
    """`MailItem[]`, los más recientes primero."""
    return mail.folder(db, user.code, folder == "sent")


@router.get("/people")
def people(user: CurrentUser, db: DB):
    """`MailPerson[]`."""
    return mail.people(db, user.code)


@router.post("", status_code=201)
async def send(request: Request, user: CurrentUser, db: DB):
    """Envía un correo de 1 a N personas: `{ recipients }`."""
    form, uploads = await read_uploads(request)
    to = [str(code) for code in form.getlist("to")]
    return mail.send(db, user, to, str(form.get("subject") or ""), str(form.get("body") or ""), uploads)


@router.get("/{mail_id}")
def detail(mail_id: str, user: CurrentUser, db: DB):
    """`MailDetail` (404 si no es de la persona)."""
    return mail.detail(db, user.code, mail_id)


@router.post("/{mail_id}/read", status_code=204)
def read(mail_id: str, user: CurrentUser, db: DB) -> Response:
    """Marca como leído un correo recibido."""
    mail.mark_read(db, user.code, mail_id)
    return Response(status_code=204)


@router.get("/{mail_id}/files/{index}")
def download(mail_id: str, index: int, user: CurrentUser, db: DB) -> Response:
    """Binario del adjunto; el tipo se deduce del nombre y siempre se descarga, nunca se abre en la página."""
    name, content = mail.attachment(db, user.code, mail_id, index)
    return file_response(File(name=name, mime_type=mimetypes.guess_type(name)[0] or "application/octet-stream"), content)
