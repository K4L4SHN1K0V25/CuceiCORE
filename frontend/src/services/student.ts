/**
 * Servicios de lectura del portal del alumno (y catálogos compartidos).
 *
 * Cada función llama a su endpoint de la API (`@backend <id>`) y devuelve
 * la "vista" lista para pintar. La API resuelve al alumno con el token de la
 * cookie: solo devuelve información que le pertenece. Si pide una clase en la
 * que no está inscrito, la API responde 404 y aquí se devuelve `null`.
 *
 * Los cálculos (promedios, estados, créditos) los hace la API con las mismas
 * reglas que `lib/academic.ts`, así los tres portales muestran la misma cifra.
 *
 * `server-only`: se ejecutan exclusivamente en el servidor.
 */
import "server-only";

import { cache } from "react";

import type { ClassGradeSummary, CurriculumStatus } from "@/lib/academic";
import { apiRequest, orNull } from "@/lib/api/client";
import type { ClassGroup, ClassSession, Course, KardexEntry, ScheduleEntry, StudentProfile } from "@/types/academic";
import type { Announcement, StudentTaskStatus, Submission, Task } from "@/types/lms";
import type { CaseStatus } from "@/types/cases";
import type { ClassInvitation, RegistrationView } from "@/types/offer";
import type { RequestCatalog, RequestTypeInfo, StudentRequest } from "@/types/requests";
import type { AcademicStanding, TuitionView } from "@/types/tuition";

// ============================================================ Catálogos compartidos

/** Respuesta de `GET /catalog/curriculum`. */
interface CurriculumResponse {
  courses: Course[];
  totalRequiredCredits: number;
}

/**
 * Malla curricular completa. `cache()` la pide una sola vez por renderizado,
 * aunque muchos componentes busquen materias.
 *
 * @backend catalog.curriculum
 */
export const getCurriculum = cache(() => apiRequest<CurriculumResponse>("catalog.curriculum"));

/**
 * Devuelve la materia de una clave (lanza error si la clave no existe en la malla).
 *
 * @backend catalog.curriculum
 */
export async function getCourse(key: string): Promise<Course> {
  const course = (await getCurriculum()).courses.find((c) => c.key === key);
  if (!course) throw new Error(`Materia desconocida: ${key}`);
  return course;
}

/**
 * Calendario escolar en curso, p. ej. "2026B".
 *
 * @backend catalog.calendar
 */
export const getCurrentCalendar = cache(async () => (await getCalendarInfo()).calendar);

/**
 * Calendario en curso con sus fechas de inicio y fin ("AAAA-MM-DD").
 *
 * @backend catalog.calendar
 */
export const getCalendarInfo = cache(() => apiRequest<{ calendar: string; startsOn: string; endsOn: string }>("catalog.calendar"));

// ============================================================ Perfil

/**
 * Perfil escolar del alumno, o `null` si no tiene expediente.
 *
 * @backend student.profile
 */
export async function getStudentProfile(): Promise<StudentProfile | null> {
  return orNull(apiRequest<StudentProfile>("student.profile"));
}

/** Datos de contacto de la cuenta ('' = sin dato). */
export interface ContactInfo {
  /** Correo institucional con el que se registró la cuenta (solo lectura). */
  email: string;
  altEmail: string;
  homePhone: string;
  mobilePhone: string;
}

/**
 * Correo y teléfonos de contacto de quien tiene la sesión.
 *
 * @backend auth.contact
 */
export function getContactInfo(): Promise<ContactInfo> {
  return apiRequest("auth.contact");
}

// ============================================================ Tutor

/** Mensaje que el alumno envió a su tutor (caso de tutorías) con las respuestas recibidas. */
export interface TutorMessage {
  /** Folio del caso, p. ej. "CS-2026-0036". */
  id: string;
  topic: string;
  title: string;
  description: string;
  status: CaseStatus;
  createdAt: string;
  /** Cómo se resolvió (solo en casos resueltos). */
  resolution: string | null;
  /** Notas de seguimiento del tutor o del personal, en orden. */
  replies: { at: string; by: string; text: string }[];
}

/** Página "Mi tutor". */
export interface TutorView {
  /** `null` si el alumno no tiene tutor asignado. */
  tutor: { code: string; name: string; email: string | null } | null;
  /** Temas de tutoría que puede elegir al escribir. */
  topics: string[];
  /** Mensajes enviados, del más reciente al más antiguo. */
  messages: TutorMessage[];
}

/**
 * Tutor asignado, temas y mensajes del alumno.
 *
 * @backend student.tutor
 */
export function getTutorView(): Promise<TutorView> {
  return apiRequest("student.tutor");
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

/** Detalle de una clase del alumno. */
export interface StudentClassDetail extends StudentClassView {
  tasks: StudentTaskView[];
  announcements: Announcement[];
  studentCount: number;
}

/**
 * Todas las clases del alumno con su resumen.
 *
 * @backend student.classes
 */
export const getStudentClasses = cache(() => apiRequest<StudentClassView[]>("student.classes"));

/**
 * Detalle de una clase: resumen, tareas, avisos y tamaño del grupo. `null` si no está inscrito.
 *
 * @backend student.class
 */
export const getStudentClass = cache((classId: string) =>
  orNull(apiRequest<StudentClassDetail>("student.class", { params: { classId } })),
);

/**
 * Una tarea concreta del alumno. `null` si no existe o no pertenece a sus clases.
 *
 * @backend student.task
 */
export const getStudentTask = cache((classId: string, taskId: string) =>
  orNull(apiRequest<StudentTaskView>("student.task", { params: { classId, taskId } })),
);

/**
 * Todas las tareas del alumno en todas sus clases, ordenadas por fecha límite.
 *
 * @backend student.tasks
 */
export const getStudentTasks = cache(() => apiRequest<StudentTaskView[]>("student.tasks"));

/**
 * Promedio del semestre en curso: media de los promedios actuales de las
 * clases que ya tienen al menos una actividad calificada.
 *
 * @backend local — cálculo sobre datos ya obtenidos; no requiere endpoint.
 */
export function semesterAverage(classes: StudentClassView[]): number | null {
  const values = classes.flatMap((c) => (c.grades.currentAverage === null ? [] : [c.grades.currentAverage]));
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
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
export const getKardexView = cache(() => apiRequest<KardexView>("student.kardex"));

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
export function getCurriculumView(): Promise<{ semester: number; courses: CurriculumCourseView[] }[]> {
  return apiRequest("student.curriculum");
}

// ============================================================ Horario

/**
 * Sesiones semanales del alumno ordenadas por día y hora.
 *
 * @backend student.schedule
 */
export function getSchedule(): Promise<ScheduleEntry[]> {
  return apiRequest("student.schedule");
}

// ============================================================ Trámites

/**
 * Solicitudes del alumno, de la más reciente a la más antigua.
 *
 * @backend student.requests
 */
export function getStudentRequests(): Promise<StudentRequest[]> {
  return apiRequest("student.requests");
}

/**
 * Una solicitud del alumno, o `null` si no existe o es de otra persona.
 *
 * @backend student.request
 */
export const getStudentRequest = cache((id: string) =>
  orNull(apiRequest<StudentRequest>("student.request", { params: { requestId: id } })),
);

/** Grupo de la oferta del calendario (alta de materia). */
export interface OfferedGroup {
  /** NRC del grupo. */
  id: string;
  courseKey: string;
  section: string;
  calendar: string;
  professorName: string;
  sessions: ClassSession[];
  /** Lugares restantes. */
  seats: number;
}

/** Grupo ofertado con la indicación de si choca con el horario actual del alumno. */
export interface AltaGroupOption extends OfferedGroup {
  conflict: boolean;
}

/**
 * Opciones para la solicitud de alta: materias disponibles o reprobadas con
 * sus grupos ofertados, lugares restantes y traslapes con su horario.
 *
 * @backend student.altaOptions
 */
export function getAltaOptions(): Promise<{ course: Course; groups: AltaGroupOption[] }[]> {
  return apiRequest("student.altaOptions");
}

/**
 * Opciones para la solicitud de baja: los grupos inscritos del alumno.
 *
 * @backend student.bajaOptions
 */
export function getBajaOptions(): Promise<{ group: ClassGroup; course: Course }[]> {
  return apiRequest("student.bajaOptions");
}

// ============================================================ Registro de materias

/**
 * Registro de materias: periodo, turno, si ya puede agendar y la oferta con
 * los lugares liberados que quedan y los choques con su horario.
 *
 * @backend student.registration
 */
export function getRegistration(): Promise<RegistrationView> {
  return apiRequest("student.registration");
}

/**
 * Aulas recién abiertas de sus grupos a las que aún no se une.
 *
 * @backend student.invitations
 */
export const getInvitations = cache(() => apiRequest<ClassInvitation[]>("student.invitations"));

/**
 * Situación escolar: materias adeudadas y qué artículo puede pedir.
 *
 * @backend student.standing
 */
export function getStanding(): Promise<AcademicStanding> {
  return apiRequest("student.standing");
}

/**
 * Orden de pago del calendario en curso y pagos anteriores.
 *
 * @backend student.tuition
 */
export function getTuition(): Promise<TuitionView> {
  return apiRequest("student.tuition");
}

/**
 * Catálogo de trámites tal como está en la base, indexado por tipo.
 * `cache()`: varias partes de la misma página lo consultan.
 *
 * @backend catalog.requestTypes
 */
export const getRequestCatalog = cache(async (): Promise<RequestCatalog> => {
  const rows = await apiRequest<RequestTypeInfo[]>("catalog.requestTypes");
  return Object.fromEntries(rows.map((row) => [row.type, row])) as RequestCatalog;
});
