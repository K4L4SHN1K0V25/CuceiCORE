/**
 * Servicios de lectura del portal del profesor.
 *
 * Igual que `services/student.ts`, cada función llama a su endpoint de la API
 * (`@backend <id>`) y devuelve la "vista" lista para pintar. La API solo
 * devuelve información de los grupos que imparte el profesor del token: si
 * pide un grupo ajeno responde 404 y aquí se devuelve `null`.
 *
 * Los promedios los calcula la API con las mismas reglas que ve el alumno.
 *
 * `server-only`: se ejecutan exclusivamente en el servidor.
 */
import "server-only";

import { cache } from "react";

import type { ClassGradeSummary } from "@/lib/academic";
import { apiRequest, orNull } from "@/lib/api/client";
import type { ClassGroup, Course, ScheduleEntry, StudentSummary } from "@/types/academic";
import type { Announcement, FileAttachment, StudentTaskStatus, Submission, Task } from "@/types/lms";
import type { TeacherAssignmentsView } from "@/types/offer";

// ============================================================ Grupos

/** Grupo visto desde el profesor, con indicadores de seguimiento. */
export interface TeacherClassView {
  group: ClassGroup;
  course: Course;
  studentCount: number;
  taskCount: number;
  /** Suma de las ponderaciones de las actividades publicadas (idealmente 100). */
  totalWeight: number;
  /** Entregas en línea enviadas que esperan calificación. */
  toReviewCount: number;
  /**
   * Calificaciones presenciales por asentar: pares alumno-actividad de
   * actividades presenciales ya realizadas (fecha pasada) sin calificación.
   */
  presencialPendingCount: number;
  /** Media de los promedios actuales de los alumnos que ya tienen alguna calificación. */
  groupAverage: number | null;
}

/**
 * Todos los grupos del profesor con sus indicadores.
 *
 * @backend teacher.classes
 */
export const getTeacherClasses = cache(() => apiRequest<TeacherClassView[]>("teacher.classes"));

/**
 * Número de alumnos distintos entre todos los grupos del profesor.
 *
 * @backend local — cálculo sobre datos ya obtenidos; no requiere endpoint.
 */
export function countDistinctStudents(classes: TeacherClassView[]): number {
  return new Set(classes.flatMap((c) => c.group.studentCodes)).size;
}

// ============================================================ Seguimiento de entregas

/** Entrega pendiente de revisión, con los datos necesarios para listarla. */
export interface ReviewItem {
  submission: Submission;
  task: Task;
  group: ClassGroup;
  course: Course;
  studentName: string;
  /** `true` si se envió después de la fecha límite. */
  late: boolean;
}

/**
 * Entregas en línea de todos los grupos del profesor que esperan
 * calificación, de la más antigua a la más reciente.
 *
 * @backend teacher.reviewQueue
 */
export function getReviewQueue(): Promise<ReviewItem[]> {
  return apiRequest("teacher.reviewQueue");
}

/** Actividad próxima a vencer con el avance de entregas del grupo. */
export interface UpcomingTaskView {
  task: Task;
  group: ClassGroup;
  course: Course;
  /** Alumnos que ya entregaron (solo aplica a actividades en línea). */
  submittedCount: number;
  studentCount: number;
}

/**
 * Actividades de los grupos del profesor cuya fecha límite cae entre ahora y
 * los próximos `days` días, ordenadas por fecha límite.
 *
 * @backend teacher.upcoming
 */
export function getUpcomingTasks(days: number): Promise<UpcomingTaskView[]> {
  return apiRequest("teacher.upcoming", { query: { days } });
}

// ============================================================ Horario

/**
 * Sesiones semanales de los grupos del profesor, ordenadas por día y hora.
 *
 * @backend teacher.schedule
 */
export function getTeacherSchedule(): Promise<ScheduleEntry[]> {
  return apiRequest("teacher.schedule");
}

// ============================================================ Detalle de una clase

/** Actividad de un grupo con el avance de entregas y calificaciones. */
export interface TeacherTaskView {
  task: Task;
  group: ClassGroup;
  course: Course;
  studentCount: number;
  /** Alumnos que subieron archivos (solo actividades en línea). */
  submittedCount: number;
  /** Alumnos con calificación asignada. */
  gradedCount: number;
  /** Entregas enviadas sin calificar. */
  toReviewCount: number;
}

/** Fila de la lista de alumnos de un grupo, con su desempeño. */
export interface RosterRow {
  student: StudentSummary;
  grades: ClassGradeSummary;
  /** Actividades en línea vencidas sin entrega. */
  missingCount: number;
  /** Actividades entregadas después de la fecha límite. */
  lateCount: number;
}

/** Detalle completo de un grupo del profesor. */
export interface TeacherClassDetail extends TeacherClassView {
  tasks: TeacherTaskView[];
  announcements: Announcement[];
  roster: RosterRow[];
}

/**
 * Detalle completo de un grupo del profesor: indicadores, actividades,
 * avisos y lista de alumnos. `null` si el grupo no existe o no es suyo.
 *
 * @backend teacher.class
 */
export const getTeacherClass = cache((classId: string) =>
  orNull(apiRequest<TeacherClassDetail>("teacher.class", { params: { classId } })),
);

// ============================================================ Actividades

/**
 * Todas las actividades de los grupos del profesor, ordenadas por fecha límite.
 *
 * @backend teacher.tasks
 */
export function getAllTeacherTasks(classId?: string): Promise<TeacherTaskView[]> {
  return apiRequest("teacher.tasks", { query: { classId } });
}

/** Fila de la lista de evaluación de una actividad. */
export interface GradingRow {
  student: StudentSummary;
  submission?: Submission;
  /** Estado de la actividad para ese alumno (mismo cálculo que ve el alumno). */
  status: StudentTaskStatus;
}

/** Actividad con la lista de evaluación del grupo. */
export interface TeacherTaskDetail extends TeacherTaskView {
  rows: GradingRow[];
}

/**
 * Una actividad con la lista de todos los alumnos del grupo y su entrega o
 * calificación. `null` si la tarea no existe o no es de un grupo del profesor.
 *
 * @backend teacher.task
 */
export const getTeacherTask = cache((classId: string, taskId: string) =>
  orNull(apiRequest<TeacherTaskDetail>("teacher.task", { params: { classId, taskId } })),
);

/**
 * Ponderación ya comprometida en cada grupo del profesor: suma de los pesos
 * de sus actividades, opcionalmente sin contar una tarea (al editarla).
 *
 * @backend teacher.committedWeights
 */
export function getCommittedWeights(excludeTaskId?: string): Promise<Record<string, number>> {
  return apiRequest("teacher.committedWeights", { query: { excludeTaskId } });
}

/**
 * Plantillas institucionales disponibles para adjuntar a una tarea (solo metadatos).
 *
 * @backend catalog.templates
 */
export function getTemplateOptions(): Promise<FileAttachment[]> {
  return apiRequest("catalog.templates");
}

// ============================================================ Libreta de calificaciones

/** Celda de la libreta: calificación o estado de la actividad para un alumno. */
export interface GradebookCell {
  status: StudentTaskStatus;
  grade?: number;
}

/** Fila de la libreta de calificaciones. */
export interface GradebookRow {
  student: StudentSummary;
  /** Una celda por actividad, en el mismo orden que `tasks`. */
  cells: GradebookCell[];
  grades: ClassGradeSummary;
}

/** Libreta completa de un grupo: actividades (columnas), alumnos (filas) y estadísticas. */
export interface Gradebook {
  group: ClassGroup;
  course: Course;
  tasks: Task[];
  rows: GradebookRow[];
  /** Promedio de cada actividad entre los alumnos calificados (mismo orden que `tasks`). */
  taskAverages: (number | null)[];
  groupAverage: number | null;
  /** Alumnos con promedio actual aprobatorio / reprobatorio / sin calificaciones. */
  passingCount: number;
  failingCount: number;
  ungradedCount: number;
}

/**
 * Libreta de calificaciones de un grupo. La "calificación final" de cada
 * alumno son los puntos acumulados (`grades.earnedPoints`, sobre 100) y el
 * "promedio actual" es el desempeño sobre lo evaluado. `null` si el grupo no
 * es del profesor.
 *
 * @backend teacher.gradebook
 */
export const getGradebook = cache((classId: string) =>
  orNull(apiRequest<Gradebook>("teacher.gradebook", { params: { classId } })),
);

// ============================================================ Alumnos

/** Alumno de alguno de los grupos del profesor, con su desempeño en ese grupo. */
export interface TeacherStudentRow extends RosterRow {
  group: ClassGroup;
  course: Course;
}

/**
 * Todos los alumnos de todos los grupos del profesor (una fila por alumno y grupo).
 *
 * @backend teacher.students
 */
export function getTeacherStudents(): Promise<TeacherStudentRow[]> {
  return apiRequest("teacher.students");
}

// ============================================================ Catálogos para formularios

/**
 * Directorio de alumnos que se pueden inscribir en una clase, ordenado por nombre.
 *
 * @backend students.directory
 */
export const getStudentDirectory = cache(() => apiRequest<StudentSummary[]>("students.directory"));

/**
 * Un grupo del profesor (sin cálculos), o `null` si no le pertenece.
 *
 * @backend teacher.class
 */
export async function getTaughtGroup(classId: string): Promise<ClassGroup | null> {
  return (await getTeacherClass(classId))?.group ?? null;
}

/**
 * Lista simple de los grupos del profesor con su materia (para selectores).
 *
 * @backend teacher.classes
 */
export async function getTaughtGroupOptions(): Promise<{ group: ClassGroup; course: Course }[]> {
  return (await getTeacherClasses()).map(({ group, course }) => ({ group, course }));
}

// ============================================================ Asignaciones

/**
 * Grupos que le asignó el administrativo (aceptados, pendientes o con
 * propuesta) y si ya puede crear los tableros.
 *
 * @backend teacher.assignments
 */
export const getAssignments = cache(() => apiRequest<TeacherAssignmentsView>("teacher.assignments"));
