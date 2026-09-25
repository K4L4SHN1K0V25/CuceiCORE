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

/** Moneda en pesos mexicanos: 85 → "$85.00". */
export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "MXN" }).format(amount);
}
