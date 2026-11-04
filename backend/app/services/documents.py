"""
PDFs de trámites: el documento oficial de una constancia o un kardex
certificado aprobado y el comprobante de trámite de cualquier solicitud.

Al aprobar, la API genera el documento y lo guarda en `lms.files` (kind
'documento') y en `requests.document_file_id`: así el documento emitido no
cambia aunque después cambien los datos del alumno (decisión #6 de
docs/PropuestaBASEDATOS.md). El contenido es el mismo de la página
imprimible del frontend (`alumno/tramites/[id]/documento`). Las copias
certificadas (acta, certificado, dictamen) no generan PDF: se entregan
impresas en ventanilla.

El comprobante (como el de SIATCE) se genera al vuelo: folio, trámite,
referencia de pago, estado y respuesta.

El PDF se escribe a mano (texto en Courier con codificación WinAnsi, que
cubre acentos y ñ) para no agregar una dependencia por un documento de texto.
"""
from __future__ import annotations

import hashlib
from datetime import date, datetime

from sqlalchemy import select

from app.core.clock import TZ, parse_iso
from app.models import Calendar, RequestType
from app.models.adm import INQUIRY_OPTIONS
from app.services import student
from app.services.data import Data

#: Etiquetas de estado de solicitud (frontend: REQUEST_STATUS).
REQUEST_STATUS = {"enviada": "Enviada", "en-revision": "En revisión", "aprobada": "Aprobada", "rechazada": "Rechazada", "cancelada": "Cancelada"}
_DAYS = ("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
_MONTHS = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
           "septiembre", "octubre", "noviembre", "diciembre")
_WEEKDAYS = ("", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")
#: Institución (frontend: siteConfig.institution).
INSTITUTION = "Centro Universitario de Ciencias Exactas e Ingenierías"
HEADER = ["UNIVERSIDAD DE GUADALAJARA", INSTITUTION, "Coordinación de Control Escolar", ""]
FOOTER = "Documento generado por CuceiCORE, proyecto académico. Sin validez oficial."


def long_date(value: datetime) -> str:
    """'jueves, 24 de septiembre de 2026' en hora de Guadalajara."""
    local = value.astimezone(TZ)
    return f"{_DAYS[local.weekday()]}, {local.day} de {_MONTHS[local.month - 1]} de {local.year}"


def _day(value: date) -> str:
    """'17 de agosto de 2026'."""
    return f"{value.day} de {_MONTHS[value.month - 1]} de {value.year}"


def _avg(value: float | None) -> str:
    """Promedio con dos decimales ('' si no hay calificaciones)."""
    return "" if value is None else f"{value:.2f}"


def seal(folio: str, code: str) -> str:
    """Sello digital: SHA-256 de folio y código (el mismo que muestra el frontend)."""
    return hashlib.sha256(f"{folio}:{code}".encode()).hexdigest().upper()


def type_info(data: Data, kind: str) -> RequestType:
    """Fila del catálogo de un tipo de trámite (título, costo, plazo y área)."""
    return data.db.get(RequestType, kind)


def response_note(request: dict) -> str | None:
    """Respuesta de Control Escolar: el comentario con que se aprobó o rechazó."""
    last = request["history"][-1]
    return last.get("note") if last["status"] in ("aprobada", "rechazada") else None


def document_lines(data: Data, request: dict, student_name: str, approved_at: datetime) -> tuple[str, list[str]]:
    """
    Título y renglones del documento según el tipo (mismas secciones que la
    página imprimible del frontend):
      - constancia-estudios: calendario vigente con sus fechas.
      - constancia-calificaciones y kardex-certificado: créditos, promedio e historial.
      - constancia-horario: materias inscritas con sus horarios.
      - constancia-ficha: créditos, promedio general y promedio por calendario.
      - constancia-beca: créditos, promedio general y del semestre anterior.
    """
    kind = request["details"]["type"]
    code = request["studentCode"]
    title = type_info(data, kind).title
    profile = data.profile(code) or {}
    kardex = student.kardex_view(data, code)
    credits = f"Ha acreditado {kardex['approvedCredits']} de {kardex['requiredCredits']} créditos del plan de estudios"
    lines = [
        *HEADER,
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
    ]
    if kind == "constancia-estudios":
        calendar = data.db.scalar(select(Calendar).where(Calendar.is_current))
        lines += [f"El calendario escolar {calendar.code} inicia el {_day(calendar.starts_on)} y termina el {_day(calendar.ends_on)}.", ""]
    if kind in ("constancia-calificaciones", "kardex-certificado", "constancia-ficha"):
        lines += [f"{credits}, con un promedio general de {_avg(kardex['generalAverage'])}.", ""]
    if kind in ("constancia-calificaciones", "kardex-certificado"):
        lines.append("Calendario  Clave    Materia                                          Créd.  Calif.")
        for block in kardex["calendars"]:
            for row in block["rows"]:
                name = row["course"]["name"] + (" (E)" if row["entry"]["type"] == "extraordinario" else "")
                lines.append(f"{block['calendar']:<11} {row['course']['key']:<8} {name[:48]:<48} "
                             f"{row['course']['credits']:>5}  {row['entry']['grade']:>6}")
        lines.append("")
    if kind == "constancia-ficha":
        lines.append("Calendario  Materias  Promedio")
        lines += [f"{b['calendar']:<11} {len(b['rows']):>8}  {_avg(b['average']):>8}" for b in kardex["calendars"]]
        lines.append("")
    if kind == "constancia-beca":
        previous = kardex["calendars"][-1] if kardex["calendars"] else None
        lines += [
            f"{credits}, con un promedio general de {_avg(kardex['generalAverage'])}"
            + (f" y un promedio de {_avg(previous['average'])} en el calendario inmediato anterior ({previous['calendar']})." if previous else "."),
            "",
        ]
    if kind == "constancia-horario":
        lines.append("NRC     Materia / Horario")
        for view in student.classes(data, code):
            group = view["group"]
            lines.append(f"{group['id']}  {view['course']['name']}")
            lines += [f"        {_WEEKDAYS[s['day']]} {s['start']}-{s['end']}, {s['room']}" for s in group["sessions"]]
        lines.append("")
    lines += [
        f"Se extiende la presente para {request['details']['purpose'].lower()}, a petición del interesado.",
        "", "", "",
        "______________________________________",
        "Coordinación de Control Escolar",
        "", "",
        f"Folio: {request['id']} · Sello digital: {seal(request['id'], code)}",
        FOOTER,
    ]
    return title, lines


def receipt_lines(data: Data, request: dict) -> list[str]:
    """Comprobante de trámite: datos de la solicitud, referencia de pago, estado y respuesta."""
    details = request["details"]
    code = request["studentCode"]
    info = type_info(data, details["type"])
    profile = data.profile(code) or {}
    copies = details.get("copies", 1)
    created = parse_iso(request["createdAt"]).astimezone(TZ)
    lines = [
        *HEADER,
        "COMPROBANTE DE TRÁMITE",
        "",
        f"Folio:                {request['id']}",
        f"Fecha de solicitud:   {long_date(created)}, {created:%H:%M} h",
        f"Alumno:               {data.name(code).upper()}",
        f"Código:               {code}",
        f"Carrera:              {profile.get('career', '')}",
        "",
        f"Trámite:              {copies} x {info.title}" if "copies" in details else f"Trámite:              {info.title}",
    ]
    if "option" in details:
        lines.append(f"Opción:               {INQUIRY_OPTIONS[details['type']][details['option']]}")
    if "courses" in details:
        owed = ", ".join(c["name"] for c in details["courses"]) or "Sin materias registradas"
        lines.append(f"Materias adeudadas:   {owed}")
        if details.get("dictamen"):
            lines.append(f"Dictamen:             {details['dictamen']}")
    if "format" in details:
        lines.append(f"Formato de entrega:   {'Digital (PDF)' if details['format'] == 'digital' else 'Impreso en ventanilla'}")
    lines += [
        f"Área que atiende:     {info.area.name}",
        f"Tiempo de respuesta:  {info.processing_days} {'día hábil' if info.processing_days == 1 else 'días hábiles'}",
    ]
    if request.get("paymentReference"):
        lines += [
            f"Costo:                ${float(info.cost) * copies:,.2f} MXN",
            f"Referencia de pago:   {request['paymentReference']}",
        ]
    lines += [
        f"Estado:               {REQUEST_STATUS[request['status']].upper()}",
        f"Respuesta:            {response_note(request) or 'RESPUESTA NO DISPONIBLE'}",
        "",
    ]
    if request.get("paymentReference"):
        lines += [
            "No es necesario pagar antes de recibir tu documento: basta con este comprobante, impreso o",
            "electrónico. El cargo aparecerá después en tu orden de pago de SIIAU.",
            "",
        ]
    lines += [
        "Horario de atención en ventanilla: lunes a viernes de 09:00 a 17:00 h.",
        "", "",
        f"Sello digital: {seal(request['id'], code)}",
        FOOTER,
    ]
    return lines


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
