/**
 * Tipos del módulo de problemáticas escolares (casos de seguimiento).
 *
 * Un "caso" registra una situación que atiende el personal administrativo y
 * que no es un trámite del catálogo: correcciones en el kardex, choques de
 * horario, quejas sobre un curso, alumnos en riesgo académico, etc. Cada caso
 * tiene un responsable, una prioridad y una bitácora con todo lo que se hizo.
 */

/** Área institucional que atiende el caso. */
export type CaseCategory = "control-escolar" | "coordinacion" | "tutorias";

/** Urgencia del caso (define el orden de atención). */
export type CasePriority = "baja" | "media" | "alta" | "urgente";

/**
 * Ciclo de vida de un caso:
 *   abierto → en-seguimiento → resuelto
 * Un caso resuelto se puede reabrir si la situación vuelve a presentarse.
 */
export type CaseStatus = "abierto" | "en-seguimiento" | "resuelto";

/** Medio por el que llegó el caso. */
export type CaseChannel = "ventanilla" | "correo" | "profesor" | "tutor" | "deteccion" | "alumno";

/** Tipo de registro de la bitácora. */
export type CaseEventKind = "creacion" | "nota" | "estado" | "prioridad" | "asignacion" | "compromiso";

/** Registro de la bitácora de un caso. */
export interface CaseEvent {
  kind: CaseEventKind;
  /** Fecha del registro (ISO). */
  at: string;
  /** Nombre de quien hizo el registro. */
  by: string;
  /** Texto del registro (nota escrita o descripción del cambio). */
  text: string;
}

/** Caso de seguimiento (problemática escolar). */
export interface SchoolCase {
  /** Folio legible, p. ej. "CS-2026-0031". */
  id: string;
  title: string;
  category: CaseCategory;
  /** Tema dentro del área (catálogo en `config/cases.ts`). */
  topic: string;
  priority: CasePriority;
  status: CaseStatus;
  /** Alumno relacionado; `null` si el caso es de un grupo o general. */
  studentCode: string | null;
  /** Quién reportó la situación (alumno, profesor, tutor…). */
  reportedBy: string;
  channel: CaseChannel;
  description: string;
  /** Código del administrativo responsable; `null` = sin asignar. */
  assigneeCode: string | null;
  createdAt: string;
  /** Fecha del último registro en la bitácora. */
  updatedAt: string;
  /** Fecha compromiso de solución (ISO) o `null` si no se fijó. */
  dueAt: string | null;
  /** Descripción de cómo se resolvió (solo en casos resueltos). */
  resolution: string | null;
  /** Bitácora completa, del registro más antiguo al más reciente. */
  log: CaseEvent[];
}
