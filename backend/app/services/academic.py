"""
Reglas y cálculos académicos (funciones puras, sin acceso a datos).

Es una copia fiel de `frontend/src/lib/academic.ts` (docs/PropuestaBACKEND.md
§8): los tres portales deben mostrar exactamente la misma cifra. Trabajan
sobre diccionarios con la forma de los tipos del frontend (`Task`,
`Submission`, `ClassSession`...), que son los que arma `services/data.py`.

Se calcula en Python y no con las vistas SQL (`lms.vw_class_grades`) porque
las vistas redondean a 2 decimales y un 59.996 se mostraría como aprobado en
la API y reprobado en el frontend.
"""
from datetime import datetime

from app.core.clock import parse_iso

#: Calificación mínima aprobatoria.
PASSING_GRADE = 60


def is_passing(grade: float) -> bool:
    """Indica si una calificación es aprobatoria."""
    return grade >= PASSING_GRADE


def average(values: list[float]) -> float | None:
    """Media aritmética; None si la lista está vacía."""
    return sum(values) / len(values) if values else None


# ---------------------------------------------------------------- Kardex y malla


def approved_course_keys(kardex: list[dict]) -> set[str]:
    """Materias con al menos una calificación aprobatoria."""
    return {e["courseKey"] for e in kardex if is_passing(e["grade"])}


def approved_credits(kardex: list[dict], curriculum: list[dict]) -> int:
    """Créditos de cada materia aprobada, contando cada materia una sola vez."""
    approved = approved_course_keys(kardex)
    return sum(c["credits"] for c in curriculum if c["key"] in approved)


def curriculum_statuses(curriculum: list[dict], kardex: list[dict], enrolled_keys: set[str]) -> dict[str, str]:
    """Estado de cada materia: aprobada → cursando → reprobada → disponible → bloqueada."""
    approved = approved_course_keys(kardex)
    attempted = {e["courseKey"] for e in kardex}
    result = {}
    for course in curriculum:
        key = course["key"]
        if key in approved:
            result[key] = "aprobada"
        elif key in enrolled_keys:
            result[key] = "cursando"
        elif key in attempted:
            result[key] = "reprobada"
        elif all(p in approved for p in course["prerequisites"]):
            result[key] = "disponible"
        else:
            result[key] = "bloqueada"
    return result


# ---------------------------------------------------------------- Tareas


def student_task_status(task: dict, submission: dict | None, current: datetime) -> str:
    """Estado de una tarea para el alumno (la calificación tiene prioridad)."""
    if submission is not None and "grade" in submission:
        return "calificada"
    if task["mode"] == "presencial":
        return "presencial"
    if submission is not None and "submittedAt" in submission:
        return "entregada-tarde" if submission["submittedAt"] > task["dueAt"] else "entregada"
    return "faltante" if parse_iso(task["dueAt"]) < current else "pendiente"


#: Situaciones que siguen cursando: reciben turno, orden de pago y pueden agendar.
ACTIVE_STATUSES = ("Activo", "Artículo 33", "Artículo 34")
#: Situación que resulta de aprobar cada solicitud por artículo. La reincorporación
#: excepcional (35) se concede con la oportunidad del 34 para el ciclo siguiente.
ARTICLE_RESULT = {"articulo-33": "Artículo 33", "articulo-34": "Artículo 34", "articulo-35": "Artículo 34"}
#: Cambios directos que puede aplicar el administrativo desde cada situación.
STATUS_TRANSITIONS = {
    "Activo": ("Artículo 33", "Baja administrativa"),
    "Artículo 33": ("Activo", "Baja artículo 33"),
    "Artículo 34": ("Activo", "Baja artículo 35"),
    "Baja administrativa": ("Activo",),
    "Baja temporal": ("Activo",),
}


def article_block(kind: str, status: str, has_owed: bool) -> str | None:
    """Por qué el alumno no puede pedir ese artículo con su situación actual; None si puede."""
    if kind == "articulo-33":
        if status != "Activo":
            return "Solo se pide estando activo."
        return None if has_owed else "No adeudas materias reprobadas."
    if kind == "articulo-34":
        return None if status == "Baja artículo 33" else "Solo se pide con baja por artículo 33."
    return None if status == "Baja artículo 35" else "Solo se pide con baja definitiva por artículo 35."


def is_actionable(status: str) -> bool:
    """Estados que requieren acción del alumno."""
    return status in ("pendiente", "faltante")


def class_grade_summary(tasks: list[dict], submissions_by_task: dict[str, dict]) -> dict:
    """
    Resumen de calificación de un alumno en una clase (`ClassGradeSummary`):
    puntos = Σ(calificación × peso / 100); promedio actual = puntos /
    ponderación evaluada × 100 (None sin calificaciones).
    """
    graded_weight = 0
    earned_points = 0.0
    total_weight = 0
    for task in tasks:
        total_weight += task["weight"]
        grade = submissions_by_task.get(task["id"], {}).get("grade")
        if grade is not None:
            graded_weight += task["weight"]
            earned_points += grade * task["weight"] / 100
    return {
        "gradedWeight": graded_weight,
        "earnedPoints": earned_points,
        "currentAverage": earned_points / graded_weight * 100 if graded_weight > 0 else None,
        "totalWeight": total_weight,
    }


# ---------------------------------------------------------------- Horario


def to_minutes(value: str) -> int:
    """'HH:MM' → minutos desde la medianoche."""
    hours, minutes = value.split(":")
    return int(hours) * 60 + int(minutes)


def sessions_overlap(a: dict, b: dict) -> bool:
    """Dos sesiones se traslapan si son el mismo día y sus intervalos se cruzan."""
    return (
        a["day"] == b["day"]
        and to_minutes(a["start"]) < to_minutes(b["end"])
        and to_minutes(b["start"]) < to_minutes(a["end"])
    )
