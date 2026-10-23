"""
Formato único de errores de la API (docs/PropuestaBACKEND.md §3):

    { "detail": "Mensaje para el usuario", "fieldErrors": { "campo": ["mensaje"] } }

El frontend (`lib/api/client.ts` → `toActionState`) muestra `detail` en un
toast y cada `fieldErrors[campo]` bajo el campo del formulario con ese nombre.
Por eso las claves son los nombres de los campos del formulario (camelCase),
igual que `z.flattenError` del frontend: solo el primer nivel del campo.
"""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

# Partes de la ubicación del error que no son nombres de campo.
_LOCATIONS = {"body", "query", "path", "header", "cookie"}

# Traducción al español de los errores más comunes de Pydantic. Los mensajes
# admiten los valores del contexto del error (p. ej. {min_length}).
_MESSAGES = {
    "missing": "Este campo es obligatorio.",
    "string_too_short": "Debe tener al menos {min_length} caracteres.",
    "string_too_long": "Debe tener como máximo {max_length} caracteres.",
    "too_short": "Debe tener al menos {min_length} elementos.",
    "too_long": "Debe tener como máximo {max_length} elementos.",
    "greater_than_equal": "Debe ser mayor o igual a {ge}.",
    "less_than_equal": "Debe ser menor o igual a {le}.",
    "greater_than": "Debe ser mayor que {gt}.",
    "less_than": "Debe ser menor que {lt}.",
    "int_parsing": "Debe ser un número entero.",
    "int_from_float": "Debe ser un número entero.",
    "string_pattern_mismatch": "El formato no es válido.",
    "literal_error": "El valor no está permitido.",
    "enum": "El valor no está permitido.",
    "datetime_parsing": "La fecha no es válida.",
    "datetime_from_date_parsing": "La fecha no es válida.",
}


class ApiError(Exception):
    """
    Error de negocio que la API devuelve tal cual al frontend.

    Uso: `raise ApiError(409, "Ya tienes una solicitud activa para ese grupo.")`
    o, ligado a un campo: `raise ApiError(400, "Revisa los campos marcados.",
    {"groupId": ["El grupo no tiene cupo."]})`.
    """

    def __init__(self, status_code: int, detail: str, field_errors: dict[str, list[str]] | None = None):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail
        self.field_errors = field_errors


def error_body(detail: str, field_errors: dict[str, list[str]] | None = None) -> dict:
    """Arma el cuerpo JSON del error; omite `fieldErrors` si está vacío."""
    body: dict = {"detail": detail}
    if field_errors:
        body["fieldErrors"] = field_errors
    return body


def _translate(error: dict) -> str:
    """Mensaje en español de un error de Pydantic (o el original si no hay traducción)."""
    template = _MESSAGES.get(error["type"])
    if template is None:
        # Errores de validadores propios (ValueError con mensaje en español).
        return error["msg"].removeprefix("Value error, ")
    try:
        return template.format(**error.get("ctx", {}))
    except KeyError:
        return template


def validation_field_errors(errors: list[dict]) -> dict[str, list[str]]:
    """
    Agrupa los errores de validación por campo. La clave es el primer nombre
    de campo de la ubicación (`("body", "sessions", 0, "start")` → `sessions`);
    si el error es del cuerpo completo, la clave es `_form`.
    """
    result: dict[str, list[str]] = {}
    for error in errors:
        names = [str(part) for part in error["loc"] if part not in _LOCATIONS]
        key = names[0] if names else "_form"
        message = _translate(error)
        if message not in result.setdefault(key, []):
            result[key].append(message)
    return result


def register_error_handlers(app: FastAPI) -> None:
    """Instala los manejadores que convierten cada error al formato único."""

    @app.exception_handler(ApiError)
    async def _api_error(_: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(error_body(exc.detail, exc.field_errors), status_code=exc.status_code)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            error_body("Revisa los campos marcados.", validation_field_errors(list(exc.errors()))),
            status_code=422,
        )

    @app.exception_handler(Exception)
    async def _unexpected_error(_: Request, exc: Exception) -> JSONResponse:
        # Sin detalles internos en la respuesta; el traceback queda en el log de uvicorn.
        return JSONResponse(error_body("Ocurrió un error en el servidor. Intenta de nuevo."), status_code=500)
