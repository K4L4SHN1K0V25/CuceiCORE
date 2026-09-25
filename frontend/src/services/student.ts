/**
 * Servicios de lectura del portal del alumno.
 *
 * Reúnen datos de la base simulada (`mocks/db`) y de las semillas
 * estáticas (malla, kardex) y los combinan en "vistas" listas para pintar.
 * Todas reciben el código del alumno y SOLO devuelven información que le
 * pertenece: si pide una clase en la que no está inscrito, obtiene `null`.
 *
 * `server-only`: se ejecutan exclusivamente en el servidor.
 */
import "server-only";

import {
  approvedCredits,
  average,
  classGradeSummary,
  compareCalendars,
  curriculumStatuses,
  isActionable,
  isPassing,
  sessionsOverlap,
  studentTaskStatus,
  type ClassGradeSummary,
  type CurriculumStatus,
} from "@/lib/academic";
import { getDb } from "@/mocks/db";
import { CURRICULUM, TOTAL_REQUIRED_CREDITS } from "@/mocks/data/curriculum";
import { offeringFor, type OfferedGroup } from "@/mocks/data/offering";
import { KARDEX, STUDENT_PROFILES } from "@/mocks/data/students";
import type { ClassGroup, Course, KardexEntry, ScheduleEntry, StudentProfile } from "@/types/academic";
import type { Announcement, StudentTaskStatus, Submission, Task } from "@/types/lms";
import type { StudentRequest } from "@/types/requests";

// ============================================================ Utilidades internas

/** Índice de materias por clave para búsquedas rápidas. */
const COURSES_BY_KEY = new Map(CURRICULUM.map((c) => [c.key, c]));

/**
 * Devuelve la materia de una clave (lanza error si la clave no existe en la malla).
 *
 * @backend catalog.curriculum
 */
export function getCourse(key: string): Course {
  const course = COURSES_BY_KEY.get(key);
  if (!course) throw new Error(`Materia desconocida: ${key}`);
  return course;
}

/** Grupos en los que está inscrito el alumno. */
function enrolledGroups(code: string): ClassGroup[] {
  return getDb().classes.filter((g) => g.studentCodes.includes(code));
}

/** Entregas del alumno indexadas por id de tarea. */
function submissionsByTask(code: string): Map<string, Submission> {
  return new Map(getDb().submissions.filter((s) => s.studentCode === code).map((s) => [s.taskId, s]));
}

// ============================================================ Perfil

/**
 * Perfil escolar del alumno, o `null` si el código no corresponde a un alumno.
 *
 * @backend student.profile
 */
export function getStudentProfile(code: string): StudentProfile | null {
  return STUDENT_PROFILES[code] ?? null;
}

// ============================================================ Aula virtual (LMS)

/** Tarea vista desde el alumno: incluye su entrega, su estado y datos de la clase. */
export interface StudentTaskView {
  task: Task;
  group: ClassGroup;
  course: Course;
  submission?: Submission;
  status: StudentTaskStatus;
}

/** Clase vista desde el alumno: grupo, materia y resumen de su desempeño. */
export interface StudentClassView {
  group: ClassGroup;
  course: Course;
  grades: ClassGradeSummary;
  /** Número de tareas pendientes o faltantes. */
  actionableCount: number;
  /** Próxima tarea pendiente (la de fecha límite más cercana). */
  nextTask?: StudentTaskView;
}

/** Construye las vistas de tarea de un grupo para el alumno, ordenadas por fecha límite. */
function buildTaskViews(group: ClassGroup, subs: Map<string, Submission>, now: Date): StudentTaskView[] {
  const course = getCourse(group.courseKey);
  return getDb()
    .tasks.filter((t) => t.classId === group.id)
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .map((task) => {
      const submission = subs.get(task.id);
      return { task, group, course, submission, status: studentTaskStatus(task, submission, now) };
    });
}

/** Construye la vista resumida de una clase. */
function buildClassView(group: ClassGroup, subs: Map<string, Submission>, now: Date): StudentClassView {
  const taskViews = buildTaskViews(group, subs, now);
  return {
    group,
    course: getCourse(group.courseKey),
    grades: classGradeSummary(taskViews.map((v) => v.task), subs),
    actionableCount: taskViews.filter((v) => isActionable(v.status)).length,
    nextTask: taskViews.find((v) => v.status === "pendiente"),
  };
}

/**
 * Todas las clases del alumno con su resumen.
 *
 * @backend student.classes
 */
export function getStudentClasses(code: string): StudentClassView[] {
  const subs = submissionsByTask(code);
  const now = new Date();
  return enrolledGroups(code).map((g) => buildClassView(g, subs, now));
}

/**
 * Detalle de una clase: resumen, tareas, avisos y tamaño del grupo. `null` si no está inscrito.
 *
 * @backend student.class
 */
export function getStudentClass(code: string, classId: string) {
  const group = enrolledGroups(code).find((g) => g.id === classId);
  if (!group) return null;
  const subs = submissionsByTask(code);
  const now = new Date();
  const announcements: Announcement[] = getDb()
    .announcements.filter((a) => a.classId === classId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)); // Más recientes primero
  return {
    ...buildClassView(group, subs, now),
    tasks: buildTaskViews(group, subs, now),
    announcements,
    studentCount: group.studentCodes.length,
  };
}

/**
 * Una tarea concreta del alumno. `null` si no existe o no pertenece a sus clases.
 *
 * @backend student.task
 */
export function getStudentTask(code: string, classId: string, taskId: string): StudentTaskView | null {
  const group = enrolledGroups(code).find((g) => g.id === classId);
  if (!group) return null;
  return buildTaskViews(group, submissionsByTask(code), new Date()).find((v) => v.task.id === taskId) ?? null;
}

/**
 * Todas las tareas del alumno en todas sus clases, ordenadas por fecha límite.
 *
 * @backend student.tasks
 */
export function getStudentTasks(code: string): StudentTaskView[] {
  const subs = submissionsByTask(code);
  const now = new Date();
  return enrolledGroups(code)
    .flatMap((g) => buildTaskViews(g, subs, now))
    .sort((a, b) => a.task.dueAt.localeCompare(b.task.dueAt));
}

/**
 * Promedio del semestre en curso: media de los promedios actuales de las
 * clases que ya tienen al menos una actividad calificada.
 *
 * @backend local — cálculo sobre datos ya obtenidos; no requiere endpoint.
 */
export function semesterAverage(classes: StudentClassView[]): number | null {
  return average(classes.flatMap((c) => (c.grades.currentAverage === null ? [] : [c.grades.currentAverage])));
}

// ============================================================ Kardex y créditos

/** Fila del kardex con los datos de la materia. */
export interface KardexRow {
  entry: KardexEntry;
  course: Course;
  passed: boolean;
}

/** Kardex agrupado por calendario, con estadísticas generales. */
export interface KardexView {
  calendars: { calendar: string; rows: KardexRow[]; average: number | null }[];
  generalAverage: number | null;
  approvedCredits: number;
  requiredCredits: number;
  approvedCount: number;
  /** Materias cursadas que aún no se han acreditado. */
  pendingFailedCount: number;
}

/**
 * @backend student.kardex
 */
export function getKardexView(code: string): KardexView {
  const kardex = KARDEX[code] ?? [];
  const calendars = [...new Set(kardex.map((e) => e.calendar))].sort(compareCalendars);
  const approvedKeys = new Set(kardex.filter((e) => isPassing(e.grade)).map((e) => e.courseKey));
  const attemptedKeys = new Set(kardex.map((e) => e.courseKey));

  return {
    calendars: calendars.map((calendar) => {
      const rows = kardex
        .filter((e) => e.calendar === calendar)
        .map((entry) => ({ entry, course: getCourse(entry.courseKey), passed: isPassing(entry.grade) }));
      return { calendar, rows, average: average(rows.map((r) => r.entry.grade)) };
    }),
    generalAverage: average(kardex.map((e) => e.grade)),
    approvedCredits: approvedCredits(kardex, CURRICULUM),
    requiredCredits: TOTAL_REQUIRED_CREDITS,
    approvedCount: approvedKeys.size,
    pendingFailedCount: [...attemptedKeys].filter((k) => !approvedKeys.has(k)).length,
  };
}

// ============================================================ Malla curricular

export interface CurriculumCourseView {
  course: Course;
  status: CurriculumStatus;
  /** Mejor calificación obtenida (si la cursó). */
  bestGrade?: number;
}

/**
 * Malla agrupada por semestre con el estado de cada materia para el alumno.
 *
 * @backend student.curriculum
 */
export function getCurriculumView(code: string) {
  const kardex = KARDEX[code] ?? [];
  const enrolledKeys = new Set(enrolledGroups(code).map((g) => g.courseKey));
  const statuses = curriculumStatuses(CURRICULUM, kardex, enrolledKeys);

  const semesters = [...new Set(CURRICULUM.map((c) => c.semester))].sort((a, b) => a - b);
  return semesters.map((semester) => ({
    semester,
    courses: CURRICULUM.filter((c) => c.semester === semester).map<CurriculumCourseView>((course) => {
      const grades = kardex.filter((e) => e.courseKey === course.key).map((e) => e.grade);
      return {
        course,
        status: statuses.get(course.key)!,
        bestGrade: grades.length ? Math.max(...grades) : undefined,
      };
    }),
  }));
}

// ============================================================ Horario

/**
 * Sesiones semanales del alumno ordenadas por día y hora.
 *
 * @backend student.schedule
 */
export function getSchedule(code: string): ScheduleEntry[] {
  return enrolledGroups(code)
    .flatMap((group) => group.sessions.map((session) => ({ session, group, course: getCourse(group.courseKey) })))
    .sort((a, b) => a.session.day - b.session.day || a.session.start.localeCompare(b.session.start));
}

// ============================================================ Trámites

/**
 * Solicitudes del alumno, de la más reciente a la más antigua.
 *
 * @backend student.requests
 */
export function getStudentRequests(code: string): StudentRequest[] {
  return getDb()
    .requests.filter((r) => r.studentCode === code)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Una solicitud del alumno, o `null` si no existe o es de otra persona.
 *
 * @backend student.request
 */
export function getStudentRequest(code: string, id: string): StudentRequest | null {
  return getDb().requests.find((r) => r.id === id && r.studentCode === code) ?? null;
}

/** Grupo ofertado con la indicación de si choca con el horario actual del alumno. */
export interface AltaGroupOption extends OfferedGroup {
  conflict: boolean;
}

/**
 * Lugares que le quedan a un grupo ofertado. Cuando Control Escolar aprueba
 * un alta, el grupo se crea en la base simulada con los alumnos inscritos por
 * ese medio; cada uno ocupa un lugar del cupo original.
 *
 * @backend catalog.offering
 */
export function offeredSeatsLeft(group: OfferedGroup): number {
  const enrolled = getDb().classes.find((g) => g.id === group.id)?.studentCodes.length ?? 0;
  return Math.max(0, group.seats - enrolled);
}

/**
 * Opciones para la solicitud de alta: materias "disponibles" (prerrequisitos
 * cumplidos, no aprobadas y no inscritas) y sus grupos ofertados. Cada grupo
 * indica si se traslapa con alguna clase que ya cursa el alumno.
 *
 * @backend student.altaOptions
 */
export function getAltaOptions(code: string): { course: Course; groups: AltaGroupOption[] }[] {
  const kardex = KARDEX[code] ?? [];
  const groups = enrolledGroups(code);
  const statuses = curriculumStatuses(CURRICULUM, kardex, new Set(groups.map((g) => g.courseKey)));
  const mySessions = groups.flatMap((g) => g.sessions);

  return CURRICULUM.filter((c) => {
    const status = statuses.get(c.key);
    // Una materia reprobada también puede darse de alta para recursarla.
    return status === "disponible" || status === "reprobada";
  }).map((course) => ({
    course,
    groups: offeringFor(course.key).map((g) => ({
      ...g,
      seats: offeredSeatsLeft(g),
      conflict: g.sessions.some((s) => mySessions.some((m) => sessionsOverlap(s, m))),
    })),
  }));
}

/**
 * Opciones para la solicitud de baja: los grupos inscritos del alumno.
 *
 * @backend student.bajaOptions
 */
export function getBajaOptions(code: string): { group: ClassGroup; course: Course }[] {
  return enrolledGroups(code).map((group) => ({ group, course: getCourse(group.courseKey) }));
}
