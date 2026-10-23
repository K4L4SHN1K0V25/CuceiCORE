"""
Modelo base de los esquemas (request y response) de la API.

La API habla JSON en camelCase, con los mismos nombres que los tipos de
`frontend/src/types` (docs/PropuestaBACKEND.md §3). En Python los campos se
escriben en snake_case y Pydantic los convierte:

    class Ejemplo(CamelModel):
        student_code: str   # en el JSON: "studentCode"
"""
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Base con alias camelCase al leer y al responder."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        validate_by_alias=True,  # acepta "studentCode" en el cuerpo...
        validate_by_name=True,  # ...y también "student_code" desde Python
        serialize_by_alias=True,  # responde siempre en camelCase
    )
