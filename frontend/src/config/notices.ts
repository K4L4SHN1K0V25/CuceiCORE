/**
 * Avisos institucionales: calendario escolar, apertura de trámites y fechas
 * de materias. Se muestran en el login (los públicos) y en el inicio de cada
 * portal (los de su rol).
 *
 * Datos de EJEMPLO escritos a mano (no vienen de la API): las fechas son del
 * calendario 2026B / 2027A como referencia, no son las oficiales de la UdeG.
 * @backend pendiente: aquí se conectaría un `GET /notices` publicado por
 * Control Escolar; la forma de `Notice` ya es la que usaría el endpoint.
 */
import type { Role } from "@/types/roles";

/** Tipo de aviso: define su ícono y su etiqueta. */
export type NoticeCategory = "calendario" | "tramites" | "materias" | "general";

export interface Notice {
  id: string;
  category: NoticeCategory;
  title: string;
  /** Una o dos frases; qué pasa y qué tiene que hacer la persona. */
  body: string;
  /** Primer día (AAAA-MM-DD, hora de Guadalajara). */
  start: string;
  /** Último día; si falta, el aviso es de un solo día. */
  end?: string;
  /** Quién lo ve: "publico" también aparece en el login. */
  audience: (Role | "publico")[];
}

/** Etiqueta visible de cada tipo de aviso. */
export const NOTICE_CATEGORY_LABELS: Record<NoticeCategory, string> = {
  calendario: "Calendario escolar",
  tramites: "Trámites",
  materias: "Materias",
  general: "General",
};

export const NOTICES: Notice[] = [
  {
    id: "fin-cursos-2026b",
    category: "calendario",
    title: "Último día de clases del 2026B",
    body: "Después de esta fecha ya no hay clases; revisa que tengas todas tus entregas.",
    start: "2026-12-05",
    audience: ["publico", "alumno", "profesor", "admin"],
  },
  {
    id: "ordinarios-2026b",
    category: "calendario",
    title: "Periodo de evaluación ordinaria",
    body: "Semana de exámenes finales. Consulta con cada profesor la fecha de su materia.",
    start: "2026-12-07",
    end: "2026-12-12",
    audience: ["publico", "alumno", "profesor"],
  },
  {
    id: "captura-calificaciones",
    category: "materias",
    title: "Captura de calificaciones ordinarias",
    body: "Registra las calificaciones finales de tus grupos antes de que cierre el periodo.",
    start: "2026-12-07",
    end: "2026-12-14",
    audience: ["profesor"],
  },
  {
    id: "extraordinarios-2026b",
    category: "calendario",
    title: "Exámenes extraordinarios",
    body: "Solo para materias no acreditadas en ordinario. El pago se hace antes del examen.",
    start: "2026-12-14",
    end: "2026-12-16",
    audience: ["publico", "alumno", "profesor"],
  },
  {
    id: "cierre-tramites-2026",
    category: "tramites",
    title: "Último día para pedir constancias este año",
    body: "Las solicitudes que lleguen después se atienden al regresar de vacaciones.",
    start: "2026-12-17",
    audience: ["publico", "alumno", "admin"],
  },
  {
    id: "vacaciones-invierno",
    category: "calendario",
    title: "Vacaciones de invierno",
    body: "No hay clases ni atención en ventanilla.",
    start: "2026-12-19",
    end: "2027-01-06",
    audience: ["publico", "alumno", "profesor", "admin"],
  },
  {
    id: "oferta-2027a",
    category: "materias",
    title: "Publicación de la oferta académica 2027A",
    body: "Ya puedes ver los grupos y horarios del siguiente calendario en \"Armar horario\".",
    start: "2027-01-05",
    audience: ["publico", "alumno", "profesor", "admin"],
  },
  {
    id: "registro-2027a",
    category: "tramites",
    title: "Registro de materias 2027A",
    body: "Arma tu horario y registra tus materias. Cada alumno tiene su día y hora asignados.",
    start: "2027-01-08",
    end: "2027-01-13",
    audience: ["publico", "alumno", "admin"],
  },
  {
    id: "inicio-2027a",
    category: "calendario",
    title: "Inicio de clases del 2027A",
    body: "Primer día de clases del nuevo calendario.",
    start: "2027-01-18",
    audience: ["publico", "alumno", "profesor", "admin"],
  },
  {
    id: "altas-bajas-2027a",
    category: "tramites",
    title: "Altas y bajas de materias",
    body: "Solicítalas en Trámites. Fuera de estas fechas ya no se aceptan cambios.",
    start: "2027-01-19",
    end: "2027-01-23",
    audience: ["publico", "alumno", "admin"],
  },
];

/** Fecha de hoy en Guadalajara como "AAAA-MM-DD" (para comparar con los avisos). */
function todayIso(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(now);
}

/** Días completos entre dos fechas "AAAA-MM-DD" (b - a). */
function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

/** Estado de un aviso respecto a hoy, en palabras. */
export interface NoticeTiming {
  /** "en-curso" cuando hoy está dentro del periodo. */
  phase: "proximo" | "en-curso";
  /** Texto corto: "Hoy", "Mañana", "En 5 días", "Termina en 2 días"… */
  label: string;
}

export function noticeTiming(notice: Notice, now: Date): NoticeTiming {
  const today = todayIso(now);
  const end = notice.end ?? notice.start;
  if (today < notice.start) {
    const d = daysBetween(today, notice.start);
    return { phase: "proximo", label: d === 1 ? "Mañana" : `En ${d} días` };
  }
  const left = daysBetween(today, end);
  if (left === 0) return { phase: "en-curso", label: notice.end ? "Termina hoy" : "Hoy" };
  return { phase: "en-curso", label: left === 1 ? "Termina mañana" : `Termina en ${left} días` };
}

/**
 * Avisos vigentes o próximos para un público, del más cercano al más lejano.
 * Los que ya terminaron se ocultan.
 */
export function getNotices(audience: Role | "publico", now: Date, limit?: number): Notice[] {
  const today = todayIso(now);
  const list = NOTICES.filter((n) => n.audience.includes(audience) && (n.end ?? n.start) >= today).sort((a, b) =>
    a.start.localeCompare(b.start),
  );
  return limit ? list.slice(0, limit) : list;
}
