"""
Lo que antes estaba escrito en el frontend ahora sale de la base: catálogo de
trámites, temas de casos y noticias públicas. Cambiar la fila cambia la respuesta.
"""
from sqlalchemy import text

from app.core.deps import get_db
from app.main import app
from tests.conftest import needs_db


def _sql(statement: str) -> None:
    """Ejecuta SQL dentro de la transacción de la prueba (se revierte al final)."""
    gen = app.dependency_overrides[get_db]()
    next(gen).execute(text(statement))
    # Termina el generador para que confirme su savepoint.
    next(gen, None)


@needs_db
def test_catalogo_de_tramites_viene_de_la_base(api):
    ana = api.as_("ana")
    types = {t["type"]: t for t in ana.get("/catalog/request-types").json()}
    assert types["constancia-horario"]["cost"] == 39 and types["constancia-horario"]["area"] == "Control Escolar"

    _sql("UPDATE adm.request_types SET cost = 77, processing_days = 9, title = 'Constancia editada' WHERE type = 'constancia-horario'")
    changed = {t["type"]: t for t in ana.get("/catalog/request-types").json()}["constancia-horario"]
    assert (changed["cost"], changed["processingDays"], changed["title"]) == (77, 9, "Constancia editada")


@needs_db
def test_tramite_deshabilitado_no_se_puede_pedir(api):
    ana = api.as_("ana")
    _sql("UPDATE adm.request_types SET is_enabled = false WHERE type IN ('uniqueid', 'constancia-horario')")
    r = ana.post("/me/requests", json={"type": "uniqueid", "option": "nuevo", "message": "Necesito mi cuenta institucional."})
    assert r.status_code == 400
    r = ana.post("/me/requests/documents", json={"items": [{"type": "constancia-horario", "copies": 1}], "purpose": "Trámite personal", "format": "digital"})
    assert r.status_code == 400
    assert {t["type"]: t for t in ana.get("/catalog/request-types").json()}["uniqueid"]["isEnabled"] is False


@needs_db
def test_temas_de_casos_vienen_de_la_base(api):
    laura = api.as_("laura")
    assert "Error en kardex" in laura.get("/catalog/case-topics").json()["control-escolar"]
    _sql("UPDATE adm.case_topics SET is_enabled = false WHERE name = 'Error en kardex'")
    assert "Error en kardex" not in laura.get("/catalog/case-topics").json()["control-escolar"]
    assert api.as_("ana").get("/catalog/case-topics").status_code == 403


@needs_db
def test_noticias_publicas_y_su_administracion(api):
    laura = api.as_("laura")
    # Sin sesión: solo lo publicado.
    public = api.client.get("/api/v1/public/news")
    assert public.status_code == 200 and len(public.json()) >= 6

    body = {"section": "Avisos", "title": "Noticia de la prueba", "summary": "Resumen suficiente.", "href": "https://www.cucei.udg.mx/aviso"}
    assert laura.post("/admin/news", json={**body, "href": "javascript:alert(1)"}).status_code == 422
    created = laura.post("/admin/news", json=body)
    assert created.status_code == 201, created.text
    news_id = created.json()["id"]
    assert any(n["id"] == news_id for n in api.client.get("/api/v1/public/news").json())

    hidden = laura.patch(f"/admin/news/{news_id}", json={"isPublished": False})
    assert hidden.json()["isPublished"] is False
    assert all(n["id"] != news_id for n in api.client.get("/api/v1/public/news").json())
    assert any(n["id"] == news_id for n in laura.get("/admin/news").json())

    assert laura.delete(f"/admin/news/{news_id}").status_code == 204
    assert laura.delete(f"/admin/news/{news_id}").status_code == 404
    assert api.as_("ana").post("/admin/news", json=body).status_code == 403
