/**
 * Servicios de lectura del portal del profesor.
 *
 * Igual que `services/student.ts`, reúnen datos de la base simulada
 * (`mocks/db`) y los combinan en "vistas" listas para pintar. Todas reciben
 * el código del profesor y SOLO devuelven información de los grupos que
 * imparte: si pide un grupo ajeno, obtiene `null`.
 *
 * Los promedios se calculan con las mismas funciones que usa el portal del
 * alumno (`lib/academic.ts`), así ambos ven exactamente la misma cifra.
 *
 * `server-only`: se ejecutan exclusivamente en el servidor.
 */
import "server-only";

import { average, classGradeSummary, isPassing, studentTaskStatus, type ClassGradeSummary } from "@/lib/academic";
import { getDb } from "@/mocks/db";
import { CURRICULUM } from "@/mocks/data/curriculum";
import { CLASSMATES } from "@/mocks/data/students";
import { TEMPLATE_FILES } from "@/mocks/data/templates";
import { MOCK_USERS } from "@/mocks/users";
import { getCourse } from "@/services/student";
import type { ClassGroup, Course, ScheduleEntry, StudentSummary } from "@/types/academic";
import type { Announcement, FileAttachment, StudentTaskStatus, Submission, Task } from "@/types/lms";

// ============================================================ Utilidades internas

/**
 * Directorio código → nombre de todos los alumnos conocidos: los que tienen
 * cuenta (rol "alumno" en el mock de usuarios) y los compañeros ficticios.
 */
const STUDENT_NAMES = new Map<string, string>([
  ...MOCK_USERS.filter((u) => u.roles.includes("alumno")).map((u) => [u.code, u.name] as const),
  ...CLASSMATES.map((s) => [s.code, s.name] as const),
]);

/**
 * Nombre de un alumno; si el código no existe en el directorio, devuelve el código.
 *
 * @backend students.directory
 */
export function getStudentName(code: string): string {
  return STUDENT_NAMES.get(code) ?? code;
}

/** Grupos que imparte el profesor, ordenados por NRC. */
function taughtGroups(code: string): ClassGroup[] {
  return getDb()
    .classes.filter((g) => g.professorCode === code)
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** Tareas de un grupo ordenadas por fecha límite. */
function groupTasks(groupId: string): Task[] {
  return getDb()
    .tasks.filter((t) => t.classId === groupId)
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

/**
 * Entregas de un grupo indexadas primero por alumno y luego por tarea:
 * `mapa.get(códigoAlumno).get(idTarea)`. Es la forma que necesita
 * `classGradeSummary` para calcular el promedio de cada alumno.
 */
function submissionsByStudent(tasks: Task[]): Map<string, Map<string, Submission>> {
  const taskIds = new Set(tasks.map((t) => t.id));
  const result = new Map<string, Map<string, Submission>>();
  for (const sub of getDb().submissions) {
    if (!taskIds.has(sub.taskId)) continue;
    if (!result.has(sub.studentCode)) result.set(sub.studentCode, new Map());
    result.get(sub.studentCode)!.set(sub.taskId, sub);
  }
  return result;
}

/** Una entrega en línea que ya se envió pero aún no se califica. */
function awaitsReview(sub: Submission | undefined): sub is Submission {
  return sub?.submittedAt !== undefined && sub.grade === undefined;
}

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

/** Construye la vista de un grupo con sus contadores y el promedio grupal. */
function buildTeacherClassView(group: ClassGroup, now: Date): TeacherClassView {
  const tasks = groupTasks(group.id);
  const subsByStudent = submissionsByStudent(tasks);
  const pastPresencial = tasks.filter((t) => t.mode === "presencial" && new Date(t.dueAt) < now);

  let toReviewCount = 0;
  let presencialPendingCount = 0;
  const studentAverages: number[] = [];

  for (const studentCode of group.studentCodes) {
    const subs = subsByStudent.get(studentCode) ?? new Map<string, Submission>();
    toReviewCount += tasks.filter((t) => awaitsReview(subs.get(t.id))).length;
    presencialPendingCount += pastPresencial.filter((t) => subs.get(t.id)?.grade === undefined).length;
    const { currentAverage } = classGradeSummary(tasks, subs);
    if (currentAverage !== null) studentAverages.push(currentAverage);
  }

  return {
    group,
    course: getCourse(group.courseKey),
    studentCount: group.studentCodes.length,
    taskCount: tasks.length,
    totalWeight: tasks.reduce((sum, t) => sum + t.weight, 0),
    toReviewCount,
    presencialPendingCount,
    groupAverage: average(studentAverages),
  };
}

/**
 * Todos los grupos del profesor con sus indicadores.
 *
 * @backend teacher.classes
 */
export function getTeacherClasses(code: string): TeacherClassView[] {
  const now = new Date();
  return taughtGroups(code).map((g) => buildTeacherClassView(g, now));
}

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
 * calificación, de la más antigua a la más reciente (primero lo que lleva
 * más tiempo esperando).
 *
 * @backend teacher.reviewQueue
 */
export function getReviewQueue(code: string): ReviewItem[] {
  const groups = new Map(taughtGroups(code).map((g) => [g.id, g]));
  const tasks = new Map(
    getDb()
      .tasks.filter((t) => groups.has(t.classId))
      .map((t) => [t.id, t]),
  );

  return getDb()
    .submissions.filter((s) => tasks.has(s.taskId) && awaitsReview(s))
    .map((submission) => {
      const task = tasks.get(submission.taskId)!;
      const group = groups.get(task.classId)!;
      return {
        submission,
        task,
        group,
        course: getCourse(group.courseKey),
        studentName: getStudentName(submission.studentCode),
        late: new Date(submission.submittedAt!) > new Date(task.dueAt),
      };
    })
    .sort((a, b) => a.submission.submittedAt!.localeCompare(b.submission.submittedAt!));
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
export function getUpcomingTasks(code: string, days: number): UpcomingTaskView[] {
  const now = Date.now();
  const limit = now + days * 24 * 60 * 60 * 1000;
  const groups = new Map(taughtGroups(code).map((g) => [g.id, g]));
  const submissions = getDb().submissions;

  return getDb()
    .tasks.filter((t) => {
      const due = new Date(t.dueAt).getTime();
      return groups.has(t.classId) && due >= now && due <= limit;
    })
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .map((task) => {
      const group = groups.get(task.classId)!;
      return {
        task,
        group,
        course: getCourse(group.courseKey),
        submittedCount: submissions.filter((s) => s.taskId === task.id && s.submittedAt !== undefined).length,
        studentCount: group.studentCodes.length,
      };
    });
}

// ============================================================ Horario

/**
 * Sesiones semanales de los grupos del profesor, ordenadas por día y hora.
 *
 * @backend teacher.schedule
 */
export function getTeacherSchedule(code: string): ScheduleEntry[] {
  return taughtGroups(code)
    .flatMap((group) => group.sessions.map((session) => ({ session, group, course: getCourse(group.courseKey) })))
    .sort((a, b) => a.session.day - b.session.day || a.session.start.localeCompare(b.session.start));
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

/** Construye la vista de profesor de una tarea a partir de las entregas de su grupo. */
function buildTeacherTaskView(task: Task, group: ClassGroup, course: Course): TeacherTaskView {
  // Solo cuentan las entregas de alumnos que siguen inscritos en el grupo.
  const subs = getDb().submissions.filter((s) => s.taskId === task.id && group.studentCodes.includes(s.studentCode));
  return {
    task,
    group,
    course,
    studentCount: group.studentCodes.length,
    submittedCount: subs.filter((s) => s.submittedAt !== undefined).length,
    gradedCount: subs.filter((s) => s.grade !== undefined).length,
    toReviewCount: subs.filter(awaitsReview).length,
  };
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

/**
 * Detalle completo de un grupo del profesor: indicadores, actividades,
 * avisos y lista de alumnos. `null` si el grupo no existe o no es suyo.
 *
 * @backend teacher.class
 */
export function getTeacherClass(code: string, classId: string) {
  const group = taughtGroups(code).find((g) => g.id === classId);
  if (!group) return null;
  const now = new Date();
  const view = buildTeacherClassView(group, now);
  const tasks = groupTasks(group.id);
  const subsByStudent = submissionsByStudent(tasks);

  const roster: RosterRow[] = group.studentCodes
    .map((studentCode) => {
      const subs = subsByStudent.get(studentCode) ?? new Map<string, Submission>();
      const statuses = tasks.map((t) => studentTaskStatus(t, subs.get(t.id), now));
      return {
        student: { code: studentCode, name: getStudentName(studentCode) },
        grades: classGradeSummary(tasks, subs),
        missingCount: statuses.filter((st) => st === "faltante").length,
        lateCount: statuses.filter((st) => st === "entregada-tarde").length,
      };
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name, "es"));

  const announcements: Announcement[] = getDb()
    .announcements.filter((a) => a.classId === classId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)); // Más recientes primero

  return {
    ...view,
    tasks: tasks.map((t) => buildTeacherTaskView(t, group, view.course)),
    announcements,
    roster,
  };
}

// ============================================================ Actividades

/**
 * Todas las actividades de los grupos del profesor, ordenadas por fecha límite.
 *
 * @backend teacher.tasks
 */
export function getAllTeacherTasks(code: string): TeacherTaskView[] {
  return taughtGroups(code)
    .flatMap((group) => {
      const course = getCourse(group.courseKey);
      return groupTasks(group.id).map((t) => buildTeacherTaskView(t, group, course));
    })
    .sort((a, b) => a.task.dueAt.localeCompare(b.task.dueAt));
}

/** Fila de la lista de evaluación de una actividad. */
export interface GradingRow {
  student: StudentSummary;
  submission?: Submission;
  /** Estado de la actividad para ese alumno (mismo cálculo que ve el alumno). */
  status: StudentTaskStatus;
}

/**
 * Una actividad con la lista de todos los alumnos del grupo y su entrega o
 * calificación. `null` si la tarea no existe o no es de un grupo del profesor.
 *
 * @backend teacher.task
 */
export function getTeacherTask(code: string, classId: string, taskId: string) {
  const group = taughtGroups(code).find((g) => g.id === classId);
  const task = group && getDb().tasks.find((t) => t.id === taskId && t.classId === classId);
  if (!group || !task) return null;
  const now = new Date();
  const subs = new Map(
    getDb()
      .submissions.filter((s) => s.taskId === taskId)
      .map((s) => [s.studentCode, s]),
  );
  const rows: GradingRow[] = group.studentCodes
    .map((studentCode) => {
      const submission = subs.get(studentCode);
      return {
        student: { code: studentCode, name: getStudentName(studentCode) },
        submission,
        status: studentTaskStatus(task, submission, now),
      };
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name, "es"));

  return { ...buildTeacherTaskView(task, group, getCourse(group.courseKey)), rows };
}

/**
 * Ponderación ya comprometida en cada grupo del profesor: suma de los pesos
 * de sus actividades, opcionalmente sin contar una tarea (al editarla).
 *
 * @backend teacher.committedWeights
 */
export function getCommittedWeights(code: string, excludeTaskId?: string): Record<string, number> {
  const result: Record<string, number> = {};
  for (const group of taughtGroups(code)) {
    result[group.id] = groupTasks(group.id)
      .filter((t) => t.id !== excludeTaskId)
      .reduce((sum, t) => sum + t.weight, 0);
  }
  return result;
}

/**
 * Plantillas institucionales disponibles para adjuntar a una tarea (solo metadatos).
 *
 * @backend catalog.templates
 */
export function getTemplateOptions(): FileAttachment[] {
  return Object.values(TEMPLATE_FILES).map(({ id, name, size, mimeType }) => ({ id, name, size, mimeType }));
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
 * "promedio actual" es el desempeño sobre lo evaluado; ver `classGradeSummary`.
 * `null` si el grupo no es del profesor.
 *
 * @backend teacher.gradebook
 */
export function getGradebook(code: string, classId: string): Gradebook | null {
  const group = taughtGroups(code).find((g) => g.id === classId);
  if (!group) return null;
  const now = new Date();
  const tasks = groupTasks(group.id);
  const subsByStudent = submissionsByStudent(tasks);

  const rows: GradebookRow[] = group.studentCodes
    .map((studentCode) => {
      const subs = subsByStudent.get(studentCode) ?? new Map<string, Submission>();
      return {
        student: { code: studentCode, name: getStudentName(studentCode) },
        cells: tasks.map((t) => {
          const sub = subs.get(t.id);
          return { status: studentTaskStatus(t, sub, now), grade: sub?.grade };
        }),
        grades: classGradeSummary(tasks, subs),
      };
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name, "es"));

  const averages = rows.flatMap((r) => (r.grades.currentAverage === null ? [] : [r.grades.currentAverage]));
  return {
    group,
    course: getCourse(group.courseKey),
    tasks,
    rows,
    // Promedio por columna: solo alumnos con calificación en esa actividad.
    taskAverages: tasks.map((_, i) => average(rows.flatMap((r) => r.cells[i].grade ?? []))),
    groupAverage: average(averages),
    passingCount: averages.filter(isPassing).length,
    failingCount: averages.filter((a) => !isPassing(a)).length,
    ungradedCount: rows.length - averages.length,
  };
}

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
export function getTeacherStudents(code: string): TeacherStudentRow[] {
  return taughtGroups(code).flatMap((g) => {
    const data = getTeacherClass(code, g.id)!;
    return data.roster.map((row) => ({ ...row, group: data.group, course: data.course }));
  });
}

// ============================================================ Catálogos para formularios

/**
 * Directorio de alumnos que se pueden inscribir en una clase, ordenado por nombre.
 *
 * @backend students.directory
 */
export function getStudentDirectory(): StudentSummary[] {
  return [...STUDENT_NAMES]
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/**
 * Materias de la malla que se pueden elegir al crear una clase.
 *
 * @backend catalog.curriculum
 */
export function getCourseOptions(): Course[] {
  return [...CURRICULUM].sort((a, b) => a.semester - b.semester || a.name.localeCompare(b.name, "es"));
}

/**
 * Un grupo del profesor (sin cálculos), o `null` si no le pertenece.
 *
 * @backend teacher.class
 */
export function getTaughtGroup(code: string, classId: string): ClassGroup | null {
  return taughtGroups(code).find((g) => g.id === classId) ?? null;
}

/**
 * Lista simple de los grupos del profesor con su materia (para selectores).
 *
 * @backend teacher.classes
 */
export function getTaughtGroupOptions(code: string): { group: ClassGroup; course: Course }[] {
  return taughtGroups(code).map((group) => ({ group, course: getCourse(group.courseKey) }));
}
