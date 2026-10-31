/**
 * Funciones de formato para mostrar datos en la interfaz (fechas, tamaños,
 * calificaciones).
 *
 * Todas las fechas se formatean en la zona horaria de Guadalajara de forma
 * explícita. Así el resultado es idéntico en el servidor (que puede estar en
 * UTC dentro de Docker) y en el navegador, lo que evita errores de hidratación.
 */

/** Zona horaria institucional. */
export const TIME_ZONE = "America/Mexico_City";
/** Configuración regional para textos y números. */
export const LOCALE = "es-MX";

/** Nombres de los días (índice 1 = lunes … 6 = sábado, como `Weekday`). */
export const WEEKDAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const dateFmt = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "short", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false,
});
const longDateFmt = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long", year: "numeric",
});
const relativeFmt = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });

/** "24 sept 2026" */
export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso));
}

/** "24 sept, 17:59" */
export function formatDateTime(iso: string): string {
  return dateTimeFmt.format(new Date(iso));
}

/** "jueves, 24 de septiembre de 2026" */
export function formatLongDate(date: Date): string {
  return longDateFmt.format(date);
}

/**
 * Tiempo relativo respecto a `now`: "en 3 días", "hace 2 horas", "mañana".
 * Elige la unidad más grande que tenga sentido (días, luego horas, luego minutos).
 */
export function formatRelative(iso: string, now: Date): string {
  const diffMs = new Date(iso).getTime() - now.getTime();
  const minutes = Math.round(diffMs / 60_000);
  const hours = Math.round(diffMs / 3_600_000);
  const days = Math.round(diffMs / 86_400_000);
  if (Math.abs(minutes) < 60) return relativeFmt.format(minutes, "minute");
  if (Math.abs(hours) < 24) return relativeFmt.format(hours, "hour");
  return relativeFmt.format(days, "day");
}

/** Nombres cortos en inglés que devuelve Intl, mapeados a 0 (domingo) … 6 (sábado). */
const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const weekdayFmt = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, weekday: "short" });

/**
 * Día de la semana (0 = domingo … 6 = sábado) en la zona horaria institucional.
 * `Date.getDay()` usaría la zona del servidor, que en Docker puede ser UTC.
 */
export function weekdayInTimeZone(date: Date): number {
  return WEEKDAY_INDEX[weekdayFmt.format(date)];
}

const hourMinuteFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/**
 * Minutos transcurridos del día (0–1439) en la zona horaria institucional,
 * comparables con `toMinutes("HH:MM")` de los horarios.
 */
export function minutesInTimeZone(date: Date): number {
  const [h, m] = hourMinuteFmt.format(date).split(":").map(Number);
  return h * 60 + m;
}

/** Tamaño de archivo legible: 1536 → "1.5 KB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Calificación con un decimal, o "—" si no existe. */
export function formatGrade(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : value.toFixed(1);
}

/**
 * Horario compacto de un grupo; junta los días con la misma hora y aula:
 * "Lun/Mié 07:00–08:55 · Módulo X · Aula 12".
 */
export function formatSessions(sessions: { day: number; start: string; end: string; room: string }[]): string {
  const slots = new Map<string, number[]>();
  for (const s of sessions) {
    const key = `${s.start}–${s.end} · ${s.room}`;
    slots.set(key, [...(slots.get(key) ?? []), s.day]);
  }
  return [...slots].map(([slot, days]) => `${days.map((d) => WEEKDAY_NAMES[d].slice(0, 3)).join("/")} ${slot}`).join("; ");
}

/** Moneda en pesos mexicanos: 85 → "$85.00". */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "MXN" }).format(amount);
}

// ---------------------------------------------------------------- Campos <input type="datetime-local">

/**
 * Desfase fijo de Guadalajara respecto a UTC. México eliminó el horario de
 * verano en 2022, por lo que la zona America/Mexico_City es siempre UTC−6.
 */
const TIME_ZONE_OFFSET = "-06:00";

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
});

/**
 * Convierte una fecha ISO al formato que espera un `<input type="datetime-local">`
 * ("2026-09-30T23:59"), expresada en la hora de Guadalajara.
 */
export function toDateTimeLocal(iso: string): string {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  // Algunos motores devuelven "24" para la medianoche; se normaliza a "00".
  const hour = p.hour === "24" ? "00" : p.hour;
  return `${p.year}-${p.month}-${p.day}T${hour}:${p.minute}`;
}

/**
 * Interpreta el valor de un `<input type="datetime-local">` como hora de
 * Guadalajara (sin importar la zona del servidor) y devuelve la fecha ISO en
 * UTC. Devuelve `null` si el texto no es una fecha válida.
 */
export function fromDateTimeLocal(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00${TIME_ZONE_OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// ---------------------------------------------------------------- Campos <input type="date">

/** Convierte una fecha ISO al formato de un `<input type="date">` ("2026-09-30"), en hora de Guadalajara. */
export function toDateInput(iso: string): string {
  return toDateTimeLocal(iso).slice(0, 10);
}

/**
 * Interpreta el valor de un `<input type="date">` como el final de ese día
 * (23:59) en Guadalajara y devuelve la fecha ISO en UTC. Se usa para fechas
 * compromiso: "a más tardar el día X". Devuelve `null` si no es válida.
 */
export function fromDateInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return fromDateTimeLocal(`${value}T23:59`);
}

// ---------------------------------------------------------------- Días hábiles

/**
 * Días hábiles (lunes a viernes) transcurridos entre dos fechas, contados en
 * la zona horaria institucional. Se usa para medir el plazo de respuesta de
 * los trámites: una solicitud recibida el viernes y revisada el lunes lleva
 * 1 día hábil. No considera días festivos.
 */
export function businessDaysBetween(startIso: string, end: Date): number {
  const DAY_MS = 86_400_000;
  // Se compara por fecha de calendario local, no por horas exactas.
  let cursor = new Date(`${toDateInput(startIso)}T12:00:00${TIME_ZONE_OFFSET}`);
  const last = toDateInput(end.toISOString());
  let count = 0;
  while (toDateInput(cursor.toISOString()) < last) {
    cursor = new Date(cursor.getTime() + DAY_MS);
    const weekday = weekdayInTimeZone(cursor);
    if (weekday >= 1 && weekday <= 5) count++;
  }
  return count;
}
