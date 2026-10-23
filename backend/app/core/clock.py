"""
Fechas y horas con las reglas de la institución (docs/PropuestaBACKEND.md §3):

  - Los instantes viajan en ISO 8601 UTC con milisegundos
    (`2026-09-25T05:59:00.000Z`), el mismo formato de `Date.toISOString()`
    del frontend, que a veces compara fechas como texto.
  - Las reglas de calendario (día de la semana, días hábiles, fechas en
    texto) se calculan en hora de Guadalajara (America/Mexico_City).
"""
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

#: Zona horaria institucional.
TZ = ZoneInfo("America/Mexico_City")

#: Meses abreviados como los escribe `Intl.DateTimeFormat("es-MX", { month: "short" })`.
_MONTHS_SHORT = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic")


def now() -> datetime:
    """Instante actual en UTC."""
    return datetime.now(timezone.utc)


def iso(value: datetime | None) -> str | None:
    """Instante → texto ISO UTC con milisegundos y sufijo Z (o None)."""
    if value is None:
        return None
    utc = value.astimezone(timezone.utc)
    return utc.strftime("%Y-%m-%dT%H:%M:%S.") + f"{utc.microsecond // 1000:03d}Z"


def parse_iso(value: str) -> datetime:
    """Texto ISO (con Z o desfase) → datetime con zona. Lanza ValueError si no es válido."""
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("La fecha debe incluir zona horaria.")
    return parsed


def local_date(value: datetime) -> date:
    """Fecha de calendario de un instante en Guadalajara."""
    return value.astimezone(TZ).date()


def local_year() -> int:
    """Año actual en Guadalajara (para los folios TR-AAAA / CS-AAAA)."""
    return datetime.now(TZ).year


def business_days_between(start: datetime, end: datetime) -> int:
    """
    Días hábiles (lunes a viernes) transcurridos entre dos instantes, contados
    por fecha de calendario en Guadalajara y sin festivos: una solicitud
    recibida el viernes y revisada el lunes lleva 1 día hábil. Igual que
    `businessDaysBetween` de `frontend/src/lib/format.ts`.
    """
    cursor, last = local_date(start), local_date(end)
    count = 0
    while cursor < last:
        cursor += timedelta(days=1)
        if cursor.weekday() < 5:  # 0 = lunes … 4 = viernes
            count += 1
    return count


def format_date(value: datetime) -> str:
    """'31 ene 2030', como `formatDate` del frontend (bitácora de casos)."""
    local = value.astimezone(TZ)
    return f"{local.day} {_MONTHS_SHORT[local.month - 1]} {local.year}"


def hhmm(value: time) -> str:
    """time(9, 0) → '09:00'."""
    return value.strftime("%H:%M")
