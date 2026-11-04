"""
Complemento de sistema-vivo.sql: la base solo guarda metadatos, así que aquí se
escribe en disco lo que el SQL no puede para que las descargas funcionen:
  - un PDF por cada entrega sin contenido (con su tamaño y huella en `lms.files`);
  - el PDF oficial de cada documento aprobado que aún no lo tiene (igual que admin.resolve).

Se puede repetir: solo toca lo que falta. Uso en sistema-vivo.sql.
"""
import hashlib

from sqlalchemy import select

from app.core import storage
from app.db.session import SessionLocal
from app.models import ClassGroup, Course, File, Request, RequestDocumentDetails, SubmissionFile, Task, User
from app.models.adm import CERTIFIED_COPY_TYPES
from app.services import documents, student
from app.services.data import Data

with SessionLocal.begin() as db:
    # Entregas: un documento corto que identifica al alumno y la actividad.
    rows = db.execute(
        select(File, Task.title, Course.name, User.name)
        .join(SubmissionFile, SubmissionFile.file_id == File.id)
        .join(Task, Task.id == SubmissionFile.task_id)
        .join(ClassGroup, ClassGroup.nrc == Task.nrc)
        .join(Course, Course.key == ClassGroup.course_key)
        .join(User, User.code == File.owner_code)
    ).all()
    written = 0
    for f, title, course, name in rows:
        if storage.read(f.storage_key) is None:
            content = documents.render_pdf([course, title, "", f"Alumno: {name} ({f.owner_code})", f"Entregado: {f.created_at:%d/%m/%Y %H:%M}"])
            storage.save(f.storage_key, content)
            f.size_bytes, f.sha256 = len(content), hashlib.sha256(content).digest()
            written += 1

    # Documentos aprobados sin PDF: las copias certificadas se entregan impresas y no llevan.
    pending = db.scalars(
        select(Request).join(RequestDocumentDetails)
        .where(Request.status == "aprobada", Request.document_file_id.is_(None), Request.type.not_in(CERTIFIED_COPY_TYPES))
    ).all()
    data = Data(db)
    for request in pending:
        approved_at = request.events[-1].at
        _, lines = documents.document_lines(data, Data.request_json(request), data.name(request.student_code), approved_at)
        pdf = student.store_file(db, kind="documento", owner=request.student_code, nrc=None, name=f"{request.id}.pdf",
                                 mime="application/pdf", content=documents.render_pdf(lines),
                                 key_prefix=f"documentos/{request.student_code}")
        request.document_file_id = pdf.id
        db.flush()

print(f"Entregas escritas: {written}. Documentos emitidos: {len(pending)}.")
