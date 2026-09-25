/**
 * Reglas y cálculos académicos (funciones puras, sin acceso a datos).
 *
 * Al no depender del servidor ni del navegador, se pueden usar en servicios,
 * Server Actions y componentes por igual, y son fáciles de probar.
 *
 * Reglas aplicadas (escala UdeG 0-100):
 *  - Una materia se aprueba con calificación ≥ 60.
 *  - Promedio general: media aritmética de TODAS las calificaciones finales
 *    registradas en el kardex (incluye reprobadas y extraordinarios).
 *  - Calificación de una clase en curso: suma ponderada de las actividades
 *    calificadas; ver `classGradeSummary`.
 */
import type { ClassSession, Course, KardexEntry } from "@/types/academic";
import type { StudentTaskStatus, Submission, Task } from "@/types/lms";

/** Calificación mínima aprobatoria. */
export const PASSING_GRADE = 60;

/** Indica si una calificación es aprobatoria. */
export function isPassing(grade: number): boolean {
  return grade >= PASSING_GRADE;
}

/** Media aritmética; devuelve `null` si la lista está vacía. */
export function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

// ---------------------------------------------------------------- Kardex

/** Claves de las materias que tienen al menos una calificación aprobatoria en el kardex. */
export function approvedCourseKeys(kardex: KardexEntry[]): Set<string> {
  return new Set(kardex.filter((e) => isPassing(e.grade)).map((e) => e.courseKey));
}

/**
 * Créditos aprobados: suma de los créditos de cada materia aprobada, contando
 * cada materia una sola vez aunque tenga varios intentos.
 */
export function approvedCredits(kardex: KardexEntry[], curriculum: readonly Course[]): number {
  const approved = approvedCourseKeys(kardex);
  return curriculum.filter((c) => approved.has(c.key)).reduce((sum, c) => sum + c.credits, 0);
}

/**
 * Ordena calendarios escolares cronológicamente ("2024A" < "2024B" < "2025A").
 * Como el formato es año + letra, basta una comparación de texto.
 */
export function compareCalendars(a: string, b: string): number {
  return a.localeCompare(b);
}

// ---------------------------------------------------------------- Malla curricular

/**
 * Estado de una materia de la malla para un alumno:
 *  - aprobada: ya la acreditó.
 *  - cursando: está inscrito en ella este calendario.
 *  - reprobada: la cursó sin acreditarla y no la está cursando.
 *  - disponible: cumple los prerrequisitos y aún no la cursa.
 *  - bloqueada: le falta al menos un prerrequisito.
 */
export type CurriculumStatus = "aprobada" | "cursando" | "reprobada" | "disponible" | "bloqueada";

/** Calcula el estado de cada materia de la malla para un alumno. */
export function curriculumStatuses(
  curriculum: readonly Course[],
  kardex: KardexEntry[],
  enrolledCourseKeys: Set<string>,
): Map<string, CurriculumStatus> {
  const approved = approvedCourseKeys(kardex);
  const attempted = new Set(kardex.map((e) => e.courseKey));
  const result = new Map<string, CurriculumStatus>();

  for (const course of curriculum) {
    let status: CurriculumStatus;
    if (approved.has(course.key)) status = "aprobada";
    else if (enrolledCourseKeys.has(course.key)) status = "cursando";
    else if (attempted.has(course.key)) status = "reprobada";
    else if (course.prerequisites.every((p) => approved.has(p))) status = "disponible";
    else status = "bloqueada";
    result.set(course.key, status);
  }
  return result;
}

// ---------------------------------------------------------------- Tareas

/**
 * Estado de una tarea para el alumno, derivado de la entrega (si existe) y
 * de la fecha actual. La calificación tiene prioridad sobre cualquier otro estado.
 */
export function studentTaskStatus(task: Task, submission: Submission | undefined, now: Date): StudentTaskStatus {
  if (submission?.grade !== undefined) return "calificada";
  if (task.mode === "presencial") return "presencial";
  if (submission?.submittedAt) {
    return new Date(submission.submittedAt) > new Date(task.dueAt) ? "entregada-tarde" : "entregada";
  }
  return new Date(task.dueAt) < now ? "faltante" : "pendiente";
}

/** Estados que requieren acción del alumno (se muestran como "por hacer"). */
export function isActionable(status: StudentTaskStatus): boolean {
  return status === "pendiente" || status === "faltante";
}

// ---------------------------------------------------------------- Calificación de una clase

/** Resumen de calificación de un alumno en una clase. */
export interface ClassGradeSummary {
  /** Suma de ponderaciones de las actividades ya calificadas (0-100). */
  gradedWeight: number;
  /** Puntos acumulados sobre la calificación final: Σ(calificación × ponderación / 100). */
  earnedPoints: number;
  /**
   * Promedio actual: desempeño sobre lo ya evaluado, en escala 0-100
   * (`earnedPoints / gradedWeight × 100`). `null` si aún no hay calificaciones.
   */
  currentAverage: number | null;
  /** Suma de ponderaciones de todas las actividades publicadas. */
  totalWeight: number;
}

/**
 * Calcula el resumen de calificaciones de un alumno en una clase.
 * Ejemplo: examen (20 %) con 90 y tarea (10 %) con 80 → puntos = 18 + 8 = 26;
 * ponderación evaluada = 30; promedio actual = 26 / 30 × 100 ≈ 86.7.
 */
export function classGradeSummary(tasks: Task[], submissionsByTask: Map<string, Submission>): ClassGradeSummary {
  let gradedWeight = 0;
  let earnedPoints = 0;
  let totalWeight = 0;

  for (const task of tasks) {
    totalWeight += task.weight;
    const grade = submissionsByTask.get(task.id)?.grade;
    if (grade !== undefined) {
      gradedWeight += task.weight;
      earnedPoints += (grade * task.weight) / 100;
    }
  }
  return {
    gradedWeight,
    earnedPoints,
    currentAverage: gradedWeight > 0 ? (earnedPoints / gradedWeight) * 100 : null,
    totalWeight,
  };
}

// ---------------------------------------------------------------- Horario

/** Convierte "HH:MM" a minutos desde la medianoche. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** Indica si dos sesiones se traslapan (mismo día e intervalos que se cruzan). */
export function sessionsOverlap(a: ClassSession, b: ClassSession): boolean {
  return a.day === b.day && toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);
}
