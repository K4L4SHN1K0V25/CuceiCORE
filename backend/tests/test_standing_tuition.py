"""
Artículos 33, 34 y 35 y colegiatura (Fase 11): el alumno solicita o paga y el
administrativo decide; cada decisión cambia la situación o la orden del alumno.
"""
from datetime import date, timedelta

from app.services.academic import article_block
from tests.conftest import needs_db

ESCRITO = "Solicito esta oportunidad porque ya regularicé mi situación y tengo un plan con mi tutor."
RESPUESTA = "La autoridad revisó tu historia académica y autorizó tu solicitud."


def test_quien_puede_pedir_cada_articulo():
    """Cada artículo corresponde a una sola etapa del reglamento."""
    assert article_block("articulo-33", "Activo", True) is None
    assert article_block("articulo-33", "Activo", False)
    assert article_block("articulo-33", "Artículo 33", True)
    assert article_block("articulo-34", "Baja artículo 33", True) is None
    assert article_block("articulo-34", "Activo", True)
    assert article_block("articulo-35", "Baja artículo 35", True) is None
    assert article_block("articulo-35", "Baja artículo 33", True)


def _approve(diego, laura, kind: str) -> dict:
    """Diego solicita el artículo y Laura lo aprueba: devuelve la solicitud resuelta."""
    r = diego.post("/me/requests", json={"type": kind, "message": ESCRITO})
    assert r.status_code == 201, r.text
    r = laura.post(f"/admin/requests/{r.json()['id']}/resolve", json={"decision": "aprobada", "note": RESPUESTA})
    assert r.status_code == 200, r.text
    return r.json()


def _change(laura, status: str, code: str = "220456789") -> None:
    r = laura.post(f"/admin/standing/{code}", json={"status": status, "note": "Cambio de situación de la prueba."})
    assert r.status_code == 200, r.text


@needs_db
def test_ciclo_completo_de_articulos(api):
    diego, laura = api.as_("diego"), api.as_("laura")
    view = diego.get("/me/standing").json()
    assert view["status"] == "Activo" and [c["key"] for c in view["owed"]] == ["FI200"]
    blocks = {a["type"]: a["block"] for a in view["articles"]}
    assert blocks["articulo-33"] is None and blocks["articulo-34"] and blocks["articulo-35"]

    # Fuera de su etapa, la API lo rechaza aunque el cliente lo intente; el escrito es obligatorio.
    assert diego.post("/me/requests", json={"type": "articulo-34", "message": ESCRITO}).status_code == 400
    r = diego.post("/me/requests", json={"type": "articulo-33", "message": "corto"})
    assert r.status_code == 422 and "message" in r.json()["fieldErrors"]

    # 33: queda en artículo y se copian las materias que adeuda; sin dictamen (lo resuelve la coordinación).
    first = _approve(diego, laura, "articulo-33")
    assert first["details"]["courses"][0]["key"] == "FI200" and "dictamen" not in first["details"]
    assert diego.get("/me/profile").json()["status"] == "Artículo 33"

    # No acredita → baja; el 34 lo aprueba el Consejo con dictamen y regresa a cursar.
    _change(laura, "Baja artículo 33")
    assert "articulo-34" in [a["type"] for a in diego.get("/me/standing").json()["articles"] if a["block"] is None]
    second = _approve(diego, laura, "articulo-34")
    assert second["details"]["dictamen"].startswith("CONS-CUCEI/CE/")
    assert diego.get("/me/profile").json()["status"] == "Artículo 34"
    assert second["details"]["dictamen"].encode("cp1252") in diego.get(f"/me/requests/{second['id']}/receipt").content

    # No acredita otra vez → baja definitiva; solo la excepción del 35 lo reincorpora, con el 34.
    _change(laura, "Baja artículo 35")
    assert _approve(diego, laura, "articulo-35")["details"]["dictamen"]
    assert diego.get("/me/profile").json()["status"] == "Artículo 34"

    # El alumno ve el historial y recibió avisos.
    history = diego.get("/me/standing").json()["history"]
    assert [h["status"] for h in history] == ["Artículo 34", "Baja artículo 35", "Artículo 34", "Baja artículo 33", "Artículo 33"]
    assert any(n["kind"] == "situacion" for n in diego.get("/auth/notifications").json()["items"])


@needs_db
def test_reglas_del_administrativo_y_revalidacion(api):
    diego, ana, laura = api.as_("diego"), api.as_("ana"), api.as_("laura")
    row = next(r for r in laura.get("/admin/standing").json() if r["code"] == "220456789")
    assert "Artículo 33" in row["transitions"] and "Activo" not in row["transitions"]

    # Saltarse etapas no se puede, y sin motivo tampoco.
    assert laura.post("/admin/standing/220456789", json={"status": "Baja artículo 35", "note": "Motivo suficiente."}).status_code == 400
    assert laura.post("/admin/standing/220456789", json={"status": "Artículo 33", "note": "x"}).status_code == 422
    # Ana no adeuda: no puede quedar en artículo 33 ni pedirlo.
    assert laura.post("/admin/standing/219345678", json={"status": "Artículo 33", "note": "Motivo suficiente."}).status_code == 400
    assert ana.post("/me/requests", json={"type": "articulo-33", "message": ESCRITO}).status_code == 400

    # Si la situación cambió mientras esperaba, aprobar ya no aplica.
    folio = diego.post("/me/requests", json={"type": "articulo-33", "message": ESCRITO}).json()["id"]
    assert diego.post("/me/requests", json={"type": "articulo-33", "message": ESCRITO}).status_code == 409
    _change(laura, "Baja administrativa")
    r = laura.post(f"/admin/requests/{folio}/resolve", json={"decision": "aprobada", "note": RESPUESTA})
    assert r.status_code == 400
    assert diego.get("/me/profile").json()["status"] == "Baja administrativa"

    # Con baja no recibe turno ni puede agendar.
    assert "no te permite agendar" in diego.get("/me/registration").json()["reason"]


@needs_db
def test_pago_con_tarjeta_y_comprobante(api):
    ana, diego, laura = api.as_("ana"), api.as_("diego"), api.as_("laura")
    order = ana.get("/me/tuition").json()["current"]
    # Colegiatura de $240 + sus 2 trámites vigentes del seed; el rechazado no se cobra.
    assert [e["amount"] for e in order["extras"]] == [39, 39]
    assert order["total"] == order["balance"] == 318 and order["status"] == "pendiente" and not order["overdue"]

    # Datos de otra persona: como si no existieran.
    assert diego.get(f"/me/tuition/{order['id']}/receipt").status_code == 404
    # Un alumno no puede registrarse un pago "en ventanilla".
    assert ana.post("/me/tuition/pay", json={"method": "ventanilla"}).status_code == 422

    r = ana.post("/me/tuition/pay", json={"method": "tarjeta"})
    assert r.status_code == 200 and r.json()["status"] == "pagada" and r.json()["paidAt"] and r.json()["paidAmount"] == 318
    assert ana.post("/me/tuition/pay", json={"method": "tarjeta"}).status_code == 409
    pdf = ana.get(f"/me/tuition/{order['id']}/receipt")
    assert pdf.headers["content-type"] == "application/pdf" and b"COMPROBANTE DE COLEGIATURA" in pdf.content

    view = laura.get("/admin/tuition?q=219345678").json()
    assert [o["id"] for o in view["orders"]] == [order["id"]]
    assert view["stats"]["collected"] >= 240
    # Una orden pagada ya no se concilia, condona ni prorroga.
    r = laura.post(f"/admin/tuition/orders/{order['id']}/action", json={"action": "waive", "note": "Motivo suficiente."})
    assert r.status_code == 409


@needs_db
def test_conciliacion_prorroga_y_ventanilla(api):
    diego, valeria, laura = api.as_("diego"), api.as_("valeria"), api.as_("laura")
    order = diego.post("/me/tuition/pay", json={"method": "transferencia"}).json()
    assert order["status"] == "por-conciliar"
    action = f"/admin/tuition/orders/{order['id']}/action"
    assert any(o["id"] == order["id"] for o in laura.get("/admin/tuition?status=por-conciliar").json()["orders"])

    # Rechazar exige motivo y regresa la orden a "por pagar".
    assert laura.post(action, json={"action": "reject"}).status_code == 422
    assert laura.post(action, json={"action": "reject", "note": "El banco no reporta ese movimiento."}).json()["status"] == "pendiente"
    assert diego.post("/me/tuition/pay", json={"method": "banco"}).json()["status"] == "por-conciliar"
    confirmed = laura.post(action, json={"action": "confirm"}).json()
    assert confirmed["status"] == "pagada" and confirmed["method"] == "banco"
    assert any(n["kind"] == "pago" for n in diego.get("/auth/notifications").json()["items"])

    # Vencida: bloquea el registro hasta que hay prórroga; una fecha pasada no sirve.
    other = valeria.get("/me/tuition").json()["current"]
    action = f"/admin/tuition/orders/{other['id']}/action"
    laura.put("/admin/tuition/period", json={"tuitionAmount": 201, "hologramAmount": 39, "dueOn": (date.today() - timedelta(days=3)).isoformat()})
    assert valeria.get("/me/tuition").json()["current"]["overdue"]
    assert "vencida" in valeria.get("/me/registration").json()["reason"]
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    r = laura.post(action, json={"action": "extend", "note": "Prórroga autorizada por Control Escolar.", "dueOn": yesterday})
    assert r.status_code == 422 and "dueOn" in r.json()["fieldErrors"]
    later = (date.today() + timedelta(days=30)).isoformat()
    r = laura.post(action, json={"action": "extend", "note": "Prórroga autorizada por Control Escolar.", "dueOn": later})
    assert r.json()["dueOn"] == later and not r.json()["overdue"]
    assert "vencida" not in (valeria.get("/me/registration").json()["reason"] or "")

    # Mover la fecha del calendario no pisa la prórroga individual; los importes sí cambian.
    laura.put("/admin/tuition/period", json={"tuitionAmount": 250, "hologramAmount": 50, "dueOn": (date.today() + timedelta(days=9)).isoformat()})
    moved = valeria.get("/me/tuition").json()["current"]
    assert moved["dueOn"] == later and moved["total"] == 300
    # Pago en ventanilla registrado por el administrativo.
    desk = laura.post(action, json={"action": "confirm"}).json()
    assert desk["status"] == "pagada" and desk["method"] == "ventanilla"
    assert [e["title"] for e in desk["history"]][-1] == "Pago conciliado"


@needs_db
def test_condonacion_y_baja_administrativa(api):
    diego, ana, laura = api.as_("diego"), api.as_("ana"), api.as_("laura")
    # Quien no paga puede quedar de baja administrativa; al condonarle regresa a activo.
    _change(laura, "Baja administrativa")
    r = diego.post("/me/requests", json={"type": "condonacion", "option": "economica", "message": "Mi familia perdió su fuente de ingresos este semestre."})
    assert r.status_code == 201, r.text
    folio = r.json()["id"]
    assert r.json()["paymentReference"]
    r = laura.post(f"/admin/requests/{folio}/resolve", json={"decision": "aprobada", "note": "La Comisión de Condonaciones autorizó tu solicitud."})
    assert r.status_code == 200, r.text
    assert diego.get("/me/tuition").json()["current"]["status"] == "condonada"
    assert diego.get("/me/profile").json()["status"] == "Activo"

    # Sin saldo por pagar no se puede pedir.
    ana.post("/me/tuition/pay", json={"method": "tarjeta"})
    r = ana.post("/me/requests", json={"type": "condonacion", "option": "salud", "message": "Tuve una enfermedad durante el semestre."})
    assert r.status_code == 400


def _request_document(student, kind: str = "constancia-horario", copies: int = 1) -> str:
    """El alumno pide un documento con costo y devuelve su folio."""
    r = student.post("/me/requests/documents", json={"items": [{"type": kind, "copies": copies}], "purpose": "Beca", "format": "digital"})
    assert r.status_code == 201, r.text
    return r.json()[0]["id"]


@needs_db
def test_tramites_se_suman_a_la_colegiatura(api):
    valeria, laura = api.as_("valeria"), api.as_("laura")
    current = lambda: valeria.get("/me/tuition").json()["current"]
    assert current()["total"] == 240 and current()["extras"] == []

    # Pedir suma (con sus copias) y cancelar quita, sin cerrar la orden.
    folio = _request_document(valeria, "constancia-horario", 2)
    order = current()
    assert order["extras"] == [{"requestId": folio, "title": order["extras"][0]["title"], "copies": 2, "amount": 78}]
    assert order["total"] == order["balance"] == 318
    assert valeria.post(f"/me/requests/{folio}/cancel").status_code == 200
    assert current()["balance"] == 240 and current()["status"] == "pendiente"

    # Se paga el saldo completo. Un trámite posterior reabre la orden solo por la diferencia.
    folio = _request_document(valeria)
    assert valeria.post("/me/tuition/pay", json={"method": "tarjeta"}).json()["paidAmount"] == 279
    second = _request_document(valeria)
    order = current()
    assert order["status"] == "pendiente" and order["balance"] == 39 and order["extrasOnly"] and order["paidAmount"] == 279

    # Deber solo un trámite no vence la orden ni impide agendar, aunque pase la fecha.
    laura.put("/admin/tuition/period", json={"tuitionAmount": 500, "hologramAmount": 39, "dueOn": (date.today() - timedelta(days=3)).isoformat()})
    order = current()
    assert not order["overdue"] and order["total"] == 318, "un cambio de importes no toca lo que ya se cubrió"
    assert "vencida" not in (valeria.get("/me/registration").json()["reason"] or "")

    # Cancelarlo vuelve a cerrar la orden.
    assert valeria.post(f"/me/requests/{second}/cancel").status_code == 200
    assert current()["status"] == "pagada" and current()["balance"] == 0

    # Rechazar un trámite ya pagado deja saldo a favor, que cubre lo siguiente.
    r = laura.post(f"/admin/requests/{folio}/resolve", json={"decision": "rechazada", "note": "No se pudo emitir el documento."})
    assert r.status_code == 200, r.text
    assert current()["status"] == "pagada" and current()["credit"] == 39
    _request_document(valeria)
    assert current()["status"] == "pagada" and current()["credit"] == 0

    # Lo pedido durante la conciliación no entra en el pago reportado: queda como saldo.
    _request_document(valeria)
    reported = valeria.post("/me/tuition/pay", json={"method": "banco"}).json()
    assert reported["reportedAmount"] == 39
    _request_document(valeria, "copia-acta")
    confirmed = laura.post(f"/admin/tuition/orders/{reported['id']}/action", json={"action": "confirm"}).json()
    assert confirmed["status"] == "pendiente" and confirmed["balance"] == 91 and confirmed["paidAmount"] == 318
    pdf = valeria.get(f"/me/tuition/{reported['id']}/receipt")
    assert pdf.status_code == 200 and b"Por pagar" in pdf.content

    # Si se rechaza un pago reportado, se vuelve a deber todo el saldo.
    reported = valeria.post("/me/tuition/pay", json={"method": "transferencia"}).json()
    r = laura.post(f"/admin/tuition/orders/{reported['id']}/action", json={"action": "reject", "note": "El banco no reporta ese movimiento."}).json()
    assert r["status"] == "pendiente" and r["balance"] == 91 and r["reportedAmount"] is None


@needs_db
def test_generar_ordenes_sin_duplicar_y_permisos(api):
    laura, ana = api.as_("laura"), api.as_("ana")
    assert laura.post("/admin/tuition/generate").json() == {"created": 0}
    assert ana.get("/admin/tuition").status_code == 403
    assert ana.get("/admin/standing").status_code == 403
    assert laura.get("/me/tuition").status_code == 403
    assert laura.put("/admin/tuition/period", json={"tuitionAmount": -1, "hologramAmount": 39, "dueOn": "2030-01-01"}).status_code == 422
