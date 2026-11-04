"""
Correo interno simulado: envío de 1 a N con adjuntos, bandejas separadas,
acceso solo para remitente y destinatarios, y copia de los avisos del sistema.
"""
from app.services import mail
from tests.conftest import needs_db

DIEGO, ANA = "220456789", "219345678"


def test_el_nombre_del_adjunto_no_sale_de_su_carpeta():
    """Un nombre malicioso no puede cambiar la ruta donde se guarda."""
    name = mail.file_path(DIEGO, "../../etc/pass wd.txt").rsplit("/", 1)[-1]
    assert name == "_.._etc_pass wd.txt"
    assert mail.file_path(DIEGO, "..").endswith("/archivo")


def _send(client, to, files=None):
    return client.post("/mail", data={"to": to, "subject": "Equipo del proyecto", "body": "Hola a todos."}, files=files or [])


@needs_db
def test_envio_de_uno_a_varios_con_adjunto(api):
    laura, ana, diego = api.as_("laura"), api.as_("ana"), api.as_("diego")
    r = _send(laura, [ANA, DIEGO, DIEGO], [("files", ("guía.txt", b"contenido", "text/plain"))])
    assert r.status_code == 201 and r.json() == {"recipients": 2}, r.text

    # Enviados lo muestra una sola vez; cada destinataria lo recibe sin leer.
    sent = laura.get("/mail", params={"folder": "sent"}).json()[0]
    assert len(sent["recipients"]) == 2 and sent["fileCount"] == 1
    received = ana.get("/mail").json()[0]
    assert received["subject"] == "Equipo del proyecto" and not received["read"]
    before = ana.get("/auth/notifications").json()["mailUnread"]

    # Leerlo solo cambia el estado de quien lo leyó; la otra fila sigue sin leer.
    assert ana.post(f"/mail/{received['id']}/read").status_code == 204
    assert ana.get("/auth/notifications").json()["mailUnread"] == before - 1
    assert not diego.get("/mail").json()[0]["read"]

    download = ana.get(f"/mail/{received['id']}/files/0")
    assert download.status_code == 200 and download.content == b"contenido"
    assert ana.get(f"/mail/{received['id']}/files/1").status_code == 404
    assert len(ana.get(f"/mail/{received['id']}").json()["recipients"]) == 2

    # Ajenos: ni el correo ni el adjunto, aunque conozcan el id de una fila.
    assert api.as_("vazquez").get(f"/mail/{received['id']}").status_code == 404
    assert api.as_("vazquez").get(f"/mail/{received['id']}/files/0").status_code == 404
    # Otra destinataria no puede marcarlo por la remitente ni por alguien más.
    diego_row = diego.get("/mail").json()[0]
    ana.post(f"/mail/{diego_row['id']}/read")
    assert not diego.get("/mail").json()[0]["read"]


@needs_db
def test_validaciones_del_envio(api):
    diego = api.as_("diego")
    r = _send(diego, [])
    assert r.status_code == 422 and "to" in r.json()["fieldErrors"]
    assert "to" in _send(diego, ["999999999"]).json()["fieldErrors"]
    # A sí mismo tampoco: no aparece en la lista de personas.
    assert "to" in _send(diego, [DIEGO]).json()["fieldErrors"]
    r = diego.post("/mail", data={"to": [ANA], "subject": " ", "body": ""})
    assert set(r.json()["fieldErrors"]) == {"subject", "body"}
    assert DIEGO not in {p["code"] for p in diego.get("/mail/people").json()}


@needs_db
def test_un_aviso_llega_como_correo_del_sistema(api):
    r = api.as_("laura").post(f"/admin/standing/{DIEGO}", json={"status": "Baja administrativa", "note": "Cambio de situación de la prueba."})
    assert r.status_code == 200, r.text
    notice = api.as_("diego").get("/auth/notifications").json()["items"][0]
    item = api.as_("diego").get("/mail").json()[0]
    assert item["subject"] == notice["title"]
    assert item["senderCode"] is None and item["sender"] == mail.SYSTEM_SENDER
    # Un envío masivo del sistema no revela a los demás destinatarios.
    assert len(api.as_("diego").get(f"/mail/{item['id']}").json()["recipients"]) == 1
