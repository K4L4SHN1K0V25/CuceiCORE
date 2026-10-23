"""
Documento oficial (PDF) de una constancia o un kardex certificado aprobado.

Al aprobar, la API genera el PDF y lo guarda en `lms.files` (kind
'documento') y en `requests.document_file_id`: así el documento emitido no
cambia aunque después cambien los datos del alumno (decisión #6 de
docs/PropuestaBASEDATOS.md). El contenido es el mismo de la página
imprimible del frontend (`alumno/tramites/[id]/documento`).

El PDF se escribe a mano (texto en Courier con codificación WinAnsi, que
cubre acentos y ñ) para no agregar una dependencia por un documento de texto.
"""
from __future__ import annotations

import hashlib
from datetime import datetime

from app.core.clock import TZ
from app.services import student
from app.services.data import Data

#: Nombres de las variantes de constancia (frontend: CONSTANCIA_KINDS).
CONSTANCIA_TITLES = {
    "estudios": "Constancia de estudios",
    "calificaciones": "Constancia de calificaciones",
    "horario": "Constancia con horario",
}
_DAYS = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
_MONTHS = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
           "septiembre", "octubre", "noviembre", "diciembre")
_WEEKDAYS = ("", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")
#: Institución (frontend: siteConfig.institution).
INSTITUTION = "Centro Universitario de Ciencias Exactas e Ingenierías"


def long_date(value: datetime) -> str:
    """'jueves, 24 de septiembre de 2026' en hora de Guadalajara."""
    local = value.astimezone(TZ)
    return f"{_DAYS[local.weekday()]}, {local.day} de {_MONTHS[local.month - 1]} de {local.year}"


def seal(folio: str, code: str) -> str:
    """Sello digital: SHA-256 de folio y código (el mismo que muestra el frontend)."""
    return hashlib.sha256(f"{folio}:{code}".encode()).hexdigest().upper()


def document_lines(data: Data, request: dict, student_name: str, approved_at: datetime) -> tuple[str, list[str]]:
    """Título y renglones del documento según el tipo de trámite."""
    details = request["details"]
    code = request["studentCode"]
    title = CONSTANCIA_TITLES[details["kind"]] if details["type"] == "constancia" else "Kardex certificado"
    profile = data.profile(code) or {}
    kardex = student.kardex_view(data, code)
    average = kardex["generalAverage"]
    lines = [
        "UNIVERSIDAD DE GUADALAJARA",
        INSTITUTION,
        "Coordinación de Control Escolar",
        "",
        f"Guadalajara, Jalisco, a {long_date(approved_at)}",
        "",
        title.upper(),
        "",
        "A QUIEN CORRESPONDA:",
        "",
        f"La Coordinación de Control Escolar del {INSTITUTION} hace constar que {student_name.upper()}, "
        f"con código {code}, es alumno(a) de la carrera de {profile.get('career', '')} ({profile.get('careerKey', '')}), "
        f"con ingreso en el calendario {profile.get('admissionCalendar', '')}, y se encuentra inscrito(a) en el "
        f"{profile.get('currentSemester', '')}.º semestre durante el calendario escolar {data.calendar}, "
        f"con estatus {profile.get('status', '')}.",
        "",
        f"Ha acreditado {kardex['approvedCredits']} de {kardex['requiredCredits']} créditos del plan de estudios, "
        f"con un promedio general de {'' if average is None else f'{average:.2f}'}.",
        "",
    ]
    if details["type"] == "kardex-certificado" or details.get("kind") == "calificaciones":
        lines.append("Calendario  Clave    Materia                                          Créd.  Calif.")
        for block in kardex["calendars"]:
            for row in block["rows"]:
                name = row["course"]["name"] + (" (E)" if row["entry"]["type"] == "extraordinario" else "")
                lines.append(f"{block['calendar']:<11} {row['course']['key']:<8} {name[:48]:<48} "
                             f"{row['course']['credits']:>5}  {row['entry']['grade']:>6}")
        lines.append("")
    if details.get("kind") == "horario":
        lines.append("NRC     Materia / Horario")
        for view in student.classes(data, code):
            group = view["group"]
            lines.append(f"{group['id']}  {view['course']['name']}")
            lines += [f"        {_WEEKDAYS[s['day']]} {s['start']}-{s['end']}, {s['room']}" for s in group["sessions"]]
        lines.append("")
    lines += [
        f"Se extiende la presente para {details['purpose'].lower()}, a petición del interesado.",
        "", "", "",
        "______________________________________",
        "Coordinación de Control Escolar",
        "", "",
        f"Folio: {request['id']} · Sello digital: {seal(request['id'], code)}",
        "Documento generado por CuceiCORE con datos simulados. Sin validez oficial.",
    ]
    return title, lines


def _wrap(line: str, width: int = 95) -> list[str]:
    """Parte un renglón largo por palabras."""
    if len(line) <= width:
        return [line]
    out, current = [], ""
    for word in line.split(" "):
        if current and len(current) + 1 + len(word) > width:
            out.append(current)
            current = word
        else:
            current = f"{current} {word}" if current else word
    return out + [current]


def _pdf_text(text: str) -> bytes:
    """Texto → bytes WinAnsi escapados para un string literal de PDF."""
    raw = text.encode("cp1252", errors="replace")
    return raw.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


def render_pdf(lines: list[str]) -> bytes:
    """PDF tamaño carta con los renglones en Courier 9 pt (columnas alineadas), paginado."""
    wrapped = [w for line in lines for w in _wrap(line)]
    per_page = 64
    pages = [wrapped[i:i + per_page] for i in range(0, len(wrapped), per_page)] or [[]]

    objects: list[bytes] = []  # objeto n = objects[n - 1]
    page_ids = []
    font_id = 3
    for page_lines in pages:
        stream = b"BT /F1 9 Tf 11 TL 50 742 Td " + b"".join(b"(" + _pdf_text(l) + b") Tj T* " for l in page_lines) + b"ET"
        content_id = 4 + len(objects)
        objects.append(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
        page_id = 4 + len(objects)
        objects.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 %d 0 R >> >> /Contents %d 0 R >>" % (font_id, content_id))
        page_ids.append(page_id)

    header = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [" + b" ".join(b"%d 0 R" % p for p in page_ids) + b"] /Count %d >>" % len(page_ids),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
    ]
    all_objects = header + objects
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for number, body in enumerate(all_objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(all_objects) + 1)
    out += b"".join(b"%010d 00000 n \n" % o for o in offsets)
    out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(all_objects) + 1, xref)
    return bytes(out)
