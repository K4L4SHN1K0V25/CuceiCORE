"""
Flujos completos de la API entre los tres portales (los mismos que recorre
`frontend/scripts/e2e/flujos.mjs` por la interfaz) y las reglas críticas:
transacción de altas y bajas, ponderaciones, calificación todo o nada,
folios y control de acceso a archivos.
"""
from tests.conftest import needs_db

pytestmark = needs_db


# ============================================================ Autenticación


def test_login_y_sesion(api):
    c = api.client
    r = c.post("/api/v1/auth/login", json={"code": "12345", "password": "x"})
    assert r.status_code == 422 and "9 dígitos" in r.json()["fieldErrors"]["code"][0]
    r = c.post("/api/v1/auth/login", json={"code": "219345678", "password": "incorrecta"})
    assert r.status_code == 401 and r.json()["detail"] == "Código o contraseña incorrectos."
    r = c.post("/api/v1/auth/login", json={"code": "300000001", "password": "x"})  # profesor sin cuenta
    assert r.status_code == 401

    assert api.login("navarro")["user"]["roles"] == ["profesor", "admin"]
    assert api.login("ana")["user"]["department"] == "Ingeniería en Computación"
    assert api.as_("ana").get("/auth/me").json()["code"] == "219345678"
    assert api.as_("ana").get("/admin/requests").status_code == 403
    assert c.get("/api/v1/me/classes").status_code == 401

    assert api.as_("ana").post("/auth/logout").status_code == 204
    assert api.as_("ana").get("/auth/me").status_code == 401  # token revocado


def test_todas_las_lecturas_responden(api):
    """Cada GET del contrato responde 200 para su rol con los datos sembrados."""
    ana, vaz, laura = api.as_("ana"), api.as_("vazquez"), api.as_("laura")
    for path in ("/catalog/calendar/current", "/catalog/curriculum", "/catalog/offering?courseKey=FI200", "/catalog/templates",
                 "/me/profile", "/me/kardex", "/me/curriculum", "/me/classes", "/me/tasks", "/me/schedule",
                 "/me/requests", "/me/enrollment-options/alta", "/me/enrollment-options/baja", "/me/tutor", "/auth/contact"):
        assert ana.get(path).status_code == 200, path
    first = ana.get("/me/classes").json()[0]["group"]["id"]
    assert ana.get(f"/me/classes/{first}").status_code == 200
    for path in ("/teaching/classes", "/teaching/tasks", "/teaching/review-queue", "/teaching/upcoming?days=7",
                 "/teaching/schedule", "/teaching/students", "/teaching/committed-weights", "/students"):
        assert vaz.get(path).status_code == 200, path
    nrc = vaz.get("/teaching/classes").json()[0]["group"]["id"]
    for path in (f"/teaching/classes/{nrc}", f"/teaching/classes/{nrc}/gradebook", f"/teaching/classes/{nrc}/gradebook.csv"):
        assert vaz.get(path).status_code == 200, path
    for path in ("/admin/requests", "/admin/requests/stats", "/admin/risk-alerts", "/admin/cases", "/admin/activity",
                 "/catalog/staff", "/admin/students/219345678/snapshot"):
        assert laura.get(path).status_code == 200, path


# ============================================================ Trámites


def test_constancia_aprobada_rechazo_y_cancelacion(api):
    ana, laura = api.as_("ana"), api.as_("laura")
    r = ana.post("/me/requests", json={"type": "constancia-estudios", "purpose": "Trámite de beca", "copies": 1, "format": "digital"})
    assert r.status_code == 201, r.text
    folio = r.json()["id"]
    assert folio.startswith("TR-") and len(folio) == 13
    assert any(v["request"]["id"] == folio for v in laura.get("/admin/requests").json())

    assert laura.post(f"/admin/requests/{folio}/take").json()["status"] == "en-revision"
    assert ana.get(f"/me/requests/{folio}").json()["history"][-1]["by"].endswith("Laura Patricia Gómez Silva")
    approved = laura.post(f"/admin/requests/{folio}/resolve", json={"decision": "aprobada", "note": ""}).json()
    assert approved["status"] == "aprobada" and "documentFileId" in approved
    pdf = ana.get(f"/me/requests/{folio}/document")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF") and b"CONSTANCIA SIN CALIFICACIONES" in pdf.content
    assert len(approved["paymentReference"]) == 30 and approved["paymentReference"].startswith("219345678")

    kardex = ana.post("/me/requests", json={"type": "kardex-certificado", "purpose": "Movilidad", "copies": 1, "format": "impreso"}).json()["id"]
    r = laura.post(f"/admin/requests/{kardex}/resolve", json={"decision": "rechazada", "note": "corto"})
    assert r.status_code == 422 and "note" in r.json()["fieldErrors"]
    rejected = laura.post(f"/admin/requests/{kardex}/resolve", json={"decision": "rechazada", "note": "Falta el comprobante de pago."}).json()
    assert [e["status"] for e in rejected["history"]] == ["enviada", "en-revision", "rechazada"]
    assert ana.get(f"/me/requests/{kardex}/document").status_code == 404

    cancelable = ana.post("/me/requests", json={"type": "constancia-horario", "purpose": "Trámite personal", "copies": 1, "format": "digital"}).json()["id"]
    assert ana.post(f"/me/requests/{cancelable}/cancel").json()["status"] == "cancelada"
    r = laura.post(f"/admin/requests/{cancelable}/take")
    assert r.status_code == 409 and "resuelta o cancelada" in r.json()["detail"]
    # Folios consecutivos.
    numbers = [int(f[-5:]) for f in (folio, kardex, cancelable)]
    assert numbers == list(range(numbers[0], numbers[0] + 3))


def test_carrito_de_documentos_y_comprobante(api):
    """Varios documentos en un envío: una solicitud por documento; las copias certificadas van impresas."""
    ana, laura = api.as_("ana"), api.as_("laura")
    body = {"items": [{"type": "copia-acta", "copies": 2}, {"type": "constancia-beca", "copies": 1}], "purpose": "Trámite de beca", "format": "digital"}
    r = ana.post("/me/requests/documents", json=body)
    assert r.status_code == 201, r.text
    acta, beca = r.json()
    assert acta["details"] == {"type": "copia-acta", "purpose": "Trámite de beca", "copies": 2, "format": "impreso"}
    assert beca["details"]["format"] == "digital" and int(beca["id"][-5:]) == int(acta["id"][-5:]) + 1

    r = ana.post("/me/requests/documents", json={**body, "items": [{"type": "copia-acta", "copies": 1}] * 2})
    assert r.status_code == 422 and "items" in r.json()["fieldErrors"]
    r = ana.post("/me/requests", json={"type": "copia-dictamen", "purpose": "Trámite personal", "copies": 1, "format": "digital"})
    assert r.status_code == 422 and "format" in r.json()["fieldErrors"]

    receipt = ana.get(f"/me/requests/{acta['id']}/receipt")
    assert receipt.status_code == 200 and receipt.content.startswith(b"%PDF")
    assert b"2 x Copia certificada de acta de nacimiento" in receipt.content and b"$182.00" in receipt.content
    assert api.as_("diego").get(f"/me/requests/{acta['id']}/receipt").status_code == 404

    # La copia aprobada no genera PDF (se entrega en ventanilla); la constancia para beca sí.
    assert "documentFileId" not in laura.post(f"/admin/requests/{acta['id']}/resolve", json={"decision": "aprobada", "note": ""}).json()
    approved = laura.post(f"/admin/requests/{beca['id']}/resolve", json={"decision": "aprobada", "note": ""}).json()
    pdf = ana.get(f"/me/requests/{beca['id']}/document")
    assert "documentFileId" in approved and b"CONSTANCIA PARA BECA" in pdf.content
    stats = {s["type"] for s in laura.get("/admin/requests/stats").json()}
    assert {"copia-acta", "constancia-beca"} <= stats and "uniqueid" not in stats


def test_aclaracion_requiere_respuesta(api):
    ana, laura = api.as_("ana"), api.as_("laura")
    r = ana.post("/me/requests", json={"type": "aclaracion-estatus", "option": "no-existe", "message": "Necesito aclarar mi estatus."})
    assert r.status_code == 422 and "option" in r.json()["fieldErrors"]
    r = ana.post("/me/requests", json={"type": "aclaracion-estatus", "option": "egresado", "message": "Ya terminé mis créditos y SIIAU no me marca egresada."})
    assert r.status_code == 201, r.text
    folio = r.json()["id"]
    assert "paymentReference" not in r.json()
    r = ana.post("/me/requests", json={"type": "aclaracion-estatus", "option": "articulo-34", "message": "Otra aclaración del mismo tipo."})
    assert r.status_code == 409

    view = next(v for v in laura.get("/admin/requests?category=aclaracion").json() if v["request"]["id"] == folio)
    assert view["summary"] == "Egresado" and view["category"] == "aclaracion"
    r = laura.post(f"/admin/requests/{folio}/resolve", json={"decision": "aprobada", "note": ""})
    assert r.status_code == 422 and "note" in r.json()["fieldErrors"]
    answer = "Tu estatus se actualizó a egresado en SIIAU."
    assert laura.post(f"/admin/requests/{folio}/resolve", json={"decision": "aprobada", "note": answer}).json()["history"][-1]["note"] == answer
    assert answer.encode("cp1252") in ana.get(f"/me/requests/{folio}/receipt").content


def test_credencial_con_archivos(api):
    ana, laura = api.as_("ana"), api.as_("laura")
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 64
    r = ana.post("/me/requests/credential", files={"photo": ("foto.png", png, "image/png"), "signature": ("firma.txt", b"x", "text/plain")})
    assert r.status_code == 422
    assert set(r.json()["fieldErrors"]) == {"signature", "idCard"}
    files = {"photo": ("foto.png", png, "image/png"), "signature": ("firma.png", png, "image/png"), "idCard": ("ine.pdf", b"%PDF-1.4", "application/pdf")}
    r = ana.post("/me/requests/credential", files=files)
    assert r.status_code == 201, r.text
    details = r.json()["details"]
    assert ana.post("/me/requests/credential", files=files).status_code == 409
    # La foto la descargan la alumna y el administrativo; nadie más.
    assert ana.get(f"/files/{details['photoFileId']}").content == png
    assert laura.get(f"/files/{details['idCardFileId']}").status_code == 200
    assert api.as_("vazquez").get(f"/files/{details['photoFileId']}").status_code == 404


def test_contacto_y_contrasena(api):
    ana = api.as_("ana")
    r = ana.put("/auth/contact", json={"altEmail": "correo-malo", "homePhone": "123", "mobilePhone": ""})
    assert r.status_code == 422 and {"altEmail", "homePhone"} <= set(r.json()["fieldErrors"])
    r = ana.put("/auth/contact", json={"altEmail": "Ana.Nueva@Gmail.com", "homePhone": "33-1234-5678", "mobilePhone": ""})
    assert r.json() == {"email": "cuceicore.ana.ramirez@gmail.com", "altEmail": "ana.nueva@gmail.com", "homePhone": "3312345678", "mobilePhone": ""}

    other = api.client.post("/api/v1/auth/login", json={"code": "219345678", "password": "Alumno2024"}).json()["accessToken"]
    r = ana.post("/auth/password", json={"currentPassword": "incorrecta", "newPassword": "NuevaClave2026"})
    assert r.status_code == 422 and "currentPassword" in r.json()["fieldErrors"]
    r = ana.post("/auth/password", json={"currentPassword": "Alumno2024", "newPassword": "corta"})
    assert r.status_code == 422 and "newPassword" in r.json()["fieldErrors"]
    assert ana.post("/auth/password", json={"currentPassword": "Alumno2024", "newPassword": "NuevaClave2026"}).status_code == 204
    # La sesión actual sigue; la otra quedó revocada; la contraseña nueva entra.
    assert ana.get("/auth/me").status_code == 200
    assert api.client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {other}"}).status_code == 401
    assert api.client.post("/api/v1/auth/login", json={"code": "219345678", "password": "NuevaClave2026"}).status_code == 200


def test_mensaje_al_tutor(api):
    ana, navarro = api.as_("ana"), api.as_("navarro")
    view = ana.get("/me/tutor").json()
    assert view["tutor"]["name"] == "Mtro. Jorge Luis Navarro Pérez" and "Riesgo académico" in view["topics"]
    assert view["messages"][0]["replies"]  # el del seed ya tiene respuesta
    r = ana.post("/me/tutor/messages", json={"topic": "Choque de horario", "title": "Duda de horario", "description": "Tema de otra área."})
    assert r.status_code == 422 and "topic" in r.json()["fieldErrors"]
    r = ana.post("/me/tutor/messages", json={"topic": "Situación personal o de salud", "title": "Necesito apoyo",
                                             "description": "Quisiera platicar sobre mi carga académica este calendario."})
    assert r.status_code == 201
    case = navarro.get(f"/admin/cases/{r.json()['id']}").json()
    # Su tutor también es administrativo: el caso le llega asignado.
    assert case["case"]["channel"] == "alumno" and case["case"]["assigneeCode"] == "205123456"
    assert ana.get("/me/tutor").json()["messages"][0]["title"] == "Necesito apoyo"


def test_alta_y_baja_se_aplican_al_aprobar(api):
    diego, laura, vaz = api.as_("diego"), api.as_("laura"), api.as_("vazquez")
    alta = diego.post("/me/requests", json={"type": "alta-materia", "courseKey": "FI200", "groupId": "205023", "reason": "Recursar la materia reprobada."})
    assert alta.status_code == 201, alta.text
    folio = alta.json()["id"]
    dup = diego.post("/me/requests", json={"type": "alta-materia", "courseKey": "FI200", "groupId": "205023", "reason": "Otra vez la misma."})
    assert dup.status_code == 409
    check = laura.get(f"/admin/requests/{folio}").json()["enrollmentCheck"]
    assert check["seatsLeft"] == 1 and check["canApply"]
    laura.post(f"/admin/requests/{folio}/resolve", json={"decision": "aprobada", "note": ""})
    assert any(e["course"]["key"] == "FI200" for e in diego.get("/me/schedule").json())
    # El grupo se llenó: otro intento de alta ya no tiene cupo.
    assert next(g for g in api.as_("ana").get("/catalog/offering?courseKey=FI200").json() if g["id"] == "205023")["seats"] == 0

    names = lambda: {r["student"]["name"] for r in vaz.get("/teaching/students").json() if r["group"]["id"] == "203435"}
    assert any("Diego" in n for n in names())
    baja = diego.post("/me/requests", json={"type": "baja-materia", "groupId": "203435", "reason": "Baja por carga académica."}).json()
    assert baja["details"]["courseKey"]  # lo completa el backend
    laura.post(f"/admin/requests/{baja['id']}/resolve", json={"decision": "aprobada", "note": ""})
    assert diego.get("/me/classes/203435").status_code == 404
    assert not any("Diego" in n for n in names())


# ============================================================ Aula virtual


def test_clase_actividad_entrega_calificacion_y_caso(api):
    ana, diego, vaz, laura, navarro = (api.as_(w) for w in ("ana", "diego", "vazquez", "laura", "navarro"))
    r = vaz.post("/teaching/classes", json={
        "courseKey": "CC605", "section": "d09", "color": "rose", "description": "Grupo de prueba.",
        "sessions": [{"day": 6, "start": "13:00", "end": "14:55", "room": "Módulo X · Aula 20"}], "studentCodes": ["219345678"],
    })
    assert r.status_code == 201, r.text
    nrc = r.json()["id"]
    assert r.json()["section"] == "D09" and int(nrc) >= 209001
    assert any(c["group"]["id"] == nrc for c in ana.get("/me/classes").json())
    assert diego.get(f"/me/classes/{nrc}").status_code == 404

    form = {"classIds": nrc, "title": "Proyecto integrador", "description": "Reporte final.", "mode": "online",
            "category": "Proyecto", "weight": "100", "dueAt": "2030-06-30T23:59:00-06:00", "announce": "on"}
    r = vaz.post("/teaching/tasks", data=form, files=[("files", ("rubrica.txt", "Rúbrica del proyecto".encode(), "text/plain"))])
    assert r.status_code == 201, r.text
    task = r.json()[0]
    over = vaz.post("/teaching/tasks", data={**form, "weight": "1"})
    assert over.status_code == 400 and "solo queda 0 %" in over.json()["fieldErrors"]["weight"][0]
    assert "Nueva actividad publicada" in ana.get(f"/me/classes/{nrc}").json()["announcements"][0]["body"]

    material = task["attachments"][0]["id"]
    assert ana.get(f"/files/{material}").text == "Rúbrica del proyecto"
    assert diego.get(f"/files/{material}").status_code == 404

    r = ana.post(f"/me/classes/{nrc}/tasks/{task['id']}/submission", data={"comment": "Adjunto mi reporte."},
                 files=[("files", ("reporte.pdf", b"%PDF reporte", "application/pdf"))])
    assert r.status_code == 201, r.text
    delivery = r.json()["files"][0]["id"]
    assert any(i["task"]["id"] == task["id"] for i in vaz.get("/teaching/review-queue").json())
    assert vaz.get(f"/files/{delivery}").status_code == 200
    assert diego.get(f"/files/{delivery}").status_code == 404

    bad = vaz.put(f"/teaching/classes/{nrc}/tasks/{task['id']}/grades", json={"grades": [{"studentCode": "219345678", "grade": 101, "feedback": ""}]})
    assert bad.status_code == 422 and "219345678" in bad.json()["fieldErrors"]
    r = vaz.put(f"/teaching/classes/{nrc}/tasks/{task['id']}/grades",
                json={"grades": [{"studentCode": "219345678", "grade": 35, "feedback": "Faltan secciones."}]})
    assert r.json() == {"updated": 1}
    view = ana.get(f"/me/classes/{nrc}/tasks/{task['id']}").json()
    assert view["status"] == "calificada" and view["submission"]["grade"] == 35
    assert ana.delete(f"/me/classes/{nrc}/tasks/{task['id']}/submission").status_code == 400

    alert = next(a for a in laura.get("/admin/risk-alerts").json() if a["studentCode"] == "219345678")
    assert any(reason.startswith("Promedio de 35.0") for reason in alert["reasons"])

    r = laura.post("/admin/cases", json={
        "category": "tutorias", "topic": "Riesgo académico", "title": "Promedio reprobatorio",
        "description": "La detección temprana reporta un promedio de 35.", "studentCode": "219345678",
        "reportedBy": "Detección temprana", "channel": "deteccion", "priority": "alta",
        "assigneeCode": "205123456", "dueAt": "2030-02-01T05:59:00.000Z",
    })
    assert r.status_code == 201, r.text
    case_id = r.json()["id"]
    assert [e["kind"] for e in r.json()["log"]] == ["creacion", "asignacion"]
    assert navarro.post(f"/admin/cases/{case_id}/notes", json={"body": "Se citó a la alumna."}).json()["status"] == "en-seguimiento"
    r = navarro.patch(f"/admin/cases/{case_id}", json={
        "status": "resuelto", "priority": "alta", "assigneeCode": "205123456",
        "dueAt": "2030-02-01T05:59:00.000Z", "resolution": "Plan de regularización con el tutor.",
    })
    assert r.json()["changes"] == 1
    log = laura.get(f"/admin/cases/{case_id}").json()["case"]["log"]
    assert any(e["text"] == "Abierto → En seguimiento." for e in log)
    assert next(a for a in laura.get("/admin/risk-alerts").json() if a["studentCode"] == "219345678")["openCaseId"] is None

    assert vaz.delete(f"/teaching/classes/{nrc}/tasks/{task['id']}").status_code == 204
    assert vaz.get(f"/files/{material}").status_code == 404
