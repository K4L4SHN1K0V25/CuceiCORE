"""
Pruebas del formato único de errores (app/core/errors.py).

Ejecutar desde backend/:  python -m pytest
No necesitan la base de datos: usan rutas de prueba propias.
"""
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import Field

from app.core.errors import ApiError, register_error_handlers
from app.schemas.base import CamelModel


class _Session(CamelModel):
    start: str = Field(pattern=r"^\d{2}:\d{2}$")


class _Payload(CamelModel):
    """Cuerpo de prueba con un campo camelCase y una lista anidada."""

    group_id: str = Field(min_length=6)
    sessions: list[_Session]


def _client() -> TestClient:
    app = FastAPI()
    register_error_handlers(app)

    @app.post("/echo")
    def echo(payload: _Payload) -> _Payload:
        return payload

    @app.get("/negocio")
    def negocio() -> None:
        raise ApiError(409, "Ya tienes una solicitud activa para ese grupo.", {"groupId": ["Duplicada."]})

    @app.get("/falla")
    def falla() -> None:
        raise RuntimeError("detalle interno")

    return TestClient(app, raise_server_exceptions=False)


def test_validacion_agrupa_por_campo_del_formulario_en_espanol():
    response = _client().post("/echo", json={"groupId": "12", "sessions": [{"start": "9"}]})
    assert response.status_code == 422
    assert response.json() == {
        "detail": "Revisa los campos marcados.",
        "fieldErrors": {
            "groupId": ["Debe tener al menos 6 caracteres."],
            "sessions": ["El formato no es válido."],
        },
    }


def test_campo_faltante():
    response = _client().post("/echo", json={"sessions": []})
    assert response.json()["fieldErrors"] == {"groupId": ["Este campo es obligatorio."]}


def test_respuesta_en_camel_case():
    response = _client().post("/echo", json={"groupId": "203435", "sessions": [{"start": "09:00"}]})
    assert response.json() == {"groupId": "203435", "sessions": [{"start": "09:00"}]}


def test_error_de_negocio():
    response = _client().get("/negocio")
    assert response.status_code == 409
    assert response.json() == {
        "detail": "Ya tienes una solicitud activa para ese grupo.",
        "fieldErrors": {"groupId": ["Duplicada."]},
    }


def test_error_inesperado_no_filtra_detalles():
    response = _client().get("/falla")
    assert response.status_code == 500
    assert response.json() == {"detail": "Ocurrió un error en el servidor. Intenta de nuevo."}
