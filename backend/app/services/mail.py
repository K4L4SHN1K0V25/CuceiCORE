"""
Correo interno simulado: nada sale a internet, todo vive en `core.mails`.

Un envío de 1 a N personas deja una fila por destinatario (cada quien tiene su
estado de lectura); las filas de un envío comparten remitente y `created_at`.
Los avisos del sistema entran por `offer.notify` con remitente vacío.

shortcut: cualquier cuenta activa puede escribirle a cualquier otra; si hace
falta limitarlo, filtrar en `people` y en la validación de `send`.
"""
from __future__ import annotations

import re
import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core import storage
from app.core.clock import iso, now
from app.core.deps import AuthUser
from app.core.errors import ApiError
from app.models import Mail, User
from app.services.data import Data, to_int_id
from app.services.student import check_files

#: Nombre que se muestra como remitente de los avisos automáticos.
SYSTEM_SENDER = "Sistema CuceiCORE"
#: Máximo de elementos de cada carpeta.
FOLDER_LIMIT = 100
MAX_SUBJECT = 120
MAX_BODY = 5000
CHECK_FIELDS = "Revisa los campos marcados."


def file_path(sender: str, name: str) -> str:
    """Ruta de un adjunto: la carpeta lleva un UUID y el nombre va sin separadores ni puntos iniciales."""
    safe = re.sub(r"[^\w. -]", "_", name).strip(" .")[:120] or "archivo"
    return f"correo/{sender}/{uuid.uuid4()}/{safe}"


def _sender_name(data: Data, mail: Mail) -> str:
    return data.name(mail.sender_code) if mail.sender_code else SYSTEM_SENDER


def _item(data: Data, mail: Mail, recipients: list[str]) -> dict:
    """`MailItem`: lo que se ve en la lista de una carpeta."""
    return {
        "id": str(mail.id), "senderCode": mail.sender_code, "sender": _sender_name(data, mail),
        "recipients": [data.name(code) for code in recipients], "subject": mail.subject, "preview": mail.body[:120],
        "fileCount": len(mail.file_paths), "createdAt": iso(mail.created_at), "read": mail.read_at is not None,
    }


def folder(db: Session, code: str, sent: bool) -> list[dict]:
    """`MailItem[]`: en enviados, las filas de un mismo envío se juntan en una sola."""
    data = Data(db)
    if not sent:
        rows = db.scalars(
            select(Mail).where(Mail.recipient_code == code)
            .order_by(Mail.created_at.desc(), Mail.id.desc()).limit(FOLDER_LIMIT)
        )
        return [_item(data, m, [code]) for m in rows]
    batches: dict = {}
    for m in db.scalars(select(Mail).where(Mail.sender_code == code).order_by(Mail.created_at.desc(), Mail.id)):
        batches.setdefault(m.created_at, []).append(m)
    return [_item(data, rows[0], [m.recipient_code for m in rows]) for rows in list(batches.values())[:FOLDER_LIMIT]]


def _own(db: Session, code: str, mail_id: str) -> Mail:
    """Correo del que la persona es remitente o destinataria; 404 en otro caso (no revela que exista)."""
    numeric = to_int_id(mail_id)
    mail = db.get(Mail, numeric) if numeric is not None else None
    if mail is None or code not in (mail.sender_code, mail.recipient_code):
        raise ApiError(404, "El correo no existe.")
    return mail


def detail(db: Session, code: str, mail_id: str) -> dict:
    """`MailDetail`. Un correo del sistema solo muestra a quien lo lee: sus envíos masivos no revelan a los demás."""
    mail = _own(db, code, mail_id)
    recipients = [mail.recipient_code] if mail.sender_code is None else list(db.scalars(
        select(Mail.recipient_code).where(Mail.sender_code == mail.sender_code, Mail.created_at == mail.created_at).order_by(Mail.id)
    ))
    files = [{"index": i, "name": path.rsplit("/", 1)[-1]} for i, path in enumerate(mail.file_paths)]
    return {**_item(Data(db), mail, recipients), "body": mail.body, "files": files}


def mark_read(db: Session, code: str, mail_id: str) -> None:
    """Marca como leído un correo recibido (no hace nada si no es de la persona)."""
    numeric = to_int_id(mail_id)
    if numeric is not None:
        db.execute(update(Mail).where(Mail.id == numeric, Mail.recipient_code == code, Mail.read_at.is_(None)).values(read_at=now()))


def attachment(db: Session, code: str, mail_id: str, index: int) -> tuple[str, bytes]:
    """(nombre, contenido) de un adjunto; 404 si no existe o el correo no es de la persona."""
    paths = _own(db, code, mail_id).file_paths
    content = storage.read(paths[index]) if 0 <= index < len(paths) else None
    if content is None:
        raise ApiError(404, "Archivo no encontrado.")
    return paths[index].rsplit("/", 1)[-1], content


def people(db: Session, code: str) -> list[dict]:
    """`MailPerson[]`: cuentas activas ordenadas por nombre, sin la propia."""
    rows = db.scalars(select(User).where(User.is_active, User.password_hash.is_not(None), User.code != code).order_by(User.name))
    return [{"code": u.code, "name": u.name, "email": u.email} for u in rows]


def send(db: Session, user: AuthUser, to: list[str], subject: str, body: str, uploads: list[tuple[str, str, bytes]]) -> dict:
    """Envía un correo de 1 a N personas: valida todo, guarda los adjuntos una vez y deja una fila por destinatario."""
    subject, body = subject.strip(), body.strip()
    codes = list(dict.fromkeys(to))
    valid = {p["code"] for p in people(db, user.code)}
    errors = {}
    if not codes:
        errors["to"] = ["Elige al menos un destinatario."]
    elif not valid.issuperset(codes):
        errors["to"] = ["Uno de los destinatarios no existe o no tiene cuenta activa."]
    if not subject or len(subject) > MAX_SUBJECT:
        errors["subject"] = [f"Escribe un asunto de máximo {MAX_SUBJECT} caracteres."]
    if not body or len(body) > MAX_BODY:
        errors["body"] = [f"Escribe un mensaje de máximo {MAX_BODY} caracteres."]
    if errors:
        raise ApiError(422, CHECK_FIELDS, errors)
    check_files(uploads, required=False)

    paths = []
    for name, _, content in uploads:
        paths.append(file_path(user.code, name))
        storage.save(paths[-1], content)
    # El mismo `current` en todas las filas identifica el envío.
    current = now()
    db.add_all(Mail(sender_code=user.code, recipient_code=code, subject=subject, body=body, file_paths=paths, created_at=current) for code in codes)
    db.flush()
    return {"recipients": len(codes)}
