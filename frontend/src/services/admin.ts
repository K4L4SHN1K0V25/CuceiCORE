/**
 * Servicios de lectura del portal administrativo.
 *
 * El personal administrativo (Control Escolar, Coordinación) ve TODAS las
 * solicitudes de trámites y todos los casos de problemáticas, a diferencia
 * del alumno y del profesor, que solo ven lo suyo. Cada función llama a su
 * endpoint de la API (`@backend <id>`); los cálculos (plazos en días hábiles,
 * validación de altas y bajas, detección temprana) los hace la API con las
 * mismas reglas que ven los otros portales.
 *
 * `server-only`: se ejecutan exclusivamente en el servidor.
 */
import "server-only";

import { cache } from "react";

import { apiRequest, orNull } from "@/lib/api/client";
import { getCurriculum } from "@/services/student";
import type { ClassSession, Course, StudentProfile } from "@/types/academic";
import type { CaseCategory, SchoolCase } from "@/types/cases";
import type { NewsItem } from "@/types/news";
import type { AdminGroupView, AdminRegistrationView, ProfessorOption } from "@/types/offer";
import type { RequestCategory, RequestType, StudentRequest } from "@/types/requests";
import type { AdminTuitionView, StandingRow } from "@/types/tuition";

// ============================================================ Personal administrativo

/** Integrante del personal que puede atender casos. */
export interface StaffMember {
  code: string;
  name: string;
  department: string;
}

/**
 * Usuarios con rol administrativo (incluye a los de rol mixto), ordenados por nombre.
 *
 * @backend catalog.staff
 */
export const getStaffOptions = cache(() => apiRequest<StaffMember[]>("catalog.staff"));

/**
 * Nombre de un integrante del personal, o `null` si el código no es de un administrativo.
 *
 * @backend catalog.staff
 */
export async function getStaffName(code: string | null): Promise<string | null> {
  if (!code) return null;
  return (await getStaffOptions()).find((s) => s.code === code)?.name ?? null;
}

// ============================================================ Solicitudes de trámites

/** Solicitud vista desde el portal administrativo, con datos de seguimiento. */
export interface AdminRequestView {
  request: StudentRequest;
  studentName: string;
  /** Nombre del trámite ("Kardex certificado", "Alta de materia"…). */
  typeTitle: string;
  /** Grupo del trámite (documento, aclaración, credencial o alta/baja). */
  category: RequestCategory;
  /** Resumen de una línea de lo que se pide. */
  summary: string;
  /** Área que resuelve el trámite. */
  area: string;
  /** `true` mientras la solicitud espera una resolución (enviada o en revisión). */
  isActive: boolean;
  /** Días hábiles transcurridos desde que se recibió (hasta hoy o hasta su resolución). */
  businessDays: number;
  /** Plazo de respuesta del trámite en días hábiles. */
  processingDays: number;
  /** Sigue activa y ya rebasó el plazo de respuesta. */
  overdue: boolean;
  /** Fecha en que se aprobó, rechazó o canceló; `null` si sigue activa. */
  closedAt: string | null;
}

/** Filtros opcionales de la bandeja de solicitudes. */
interface RequestFilters {
  status?: string;
  type?: string;
  category?: string;
  q?: string;
  studentCode?: string;
}

/**
 * Solicitudes (todas o filtradas), de la más reciente a la más antigua.
 *
 * @backend admin.requests
 */
export function getAdminRequests(filters: RequestFilters = {}): Promise<AdminRequestView[]> {
  return apiRequest("admin.requests", { query: { ...filters } });
}

/** Resultado de validar un alta o una baja contra la situación actual del alumno. */
export interface EnrollmentCheck {
  kind: "alta" | "baja";
  course: Course;
  section: string;
  groupId: string;
  professorName: string;
  sessions: ClassSession[];
  /** Lugares que quedan en el grupo (solo altas). */
  seatsLeft: number | null;
  /** Reglas revisadas; todas deben cumplirse para aplicar el movimiento. */
  checks: { label: string; ok: boolean }[];
  /** `true` si el movimiento se puede aplicar al aprobar. */
  canApply: boolean;
}

/** Detalle administrativo de una solicitud. */
interface AdminRequestDetail extends AdminRequestView {
  enrollmentCheck: EnrollmentCheck | null;
}

/**
 * Una solicitud por folio, o `null` si no existe.
 *
 * @backend admin.request
 */
export const getAdminRequest = cache((id: string) =>
  orNull(apiRequest<AdminRequestDetail>("admin.request", { params: { requestId: id } })),
);

/**
 * Validación de un alta o una baja contra la situación actual (cupo,
 * traslapes, inscripción); `null` en constancias y kardex. La API la
 * recalcula en cada consulta y otra vez al aprobar.
 *
 * @backend admin.request
 */
export async function getEnrollmentCheck(id: string): Promise<EnrollmentCheck | null> {
  return (await getAdminRequest(id))?.enrollmentCheck ?? null;
}

/**
 * Solicitudes activas, de la más antigua a la más reciente (orden de atención).
 *
 * @backend admin.requests
 */
export async function getRequestQueue(): Promise<AdminRequestView[]> {
  return (await getAdminRequests()).filter((v) => v.isActive).reverse();
}

/**
 * Solicitudes de un alumno (para el expediente en el detalle de una solicitud o un caso).
 *
 * @backend admin.requests
 */
export function getRequestsOfStudent(code: string): Promise<AdminRequestView[]> {
  return getAdminRequests({ studentCode: code });
}

/** Indicadores por tipo de trámite para el panel principal. */
export interface RequestTypeStats {
  type: RequestType;
  title: string;
  active: number;
  approved: number;
  rejected: number;
  /** Promedio de días hábiles que tardó en resolverse (aprobadas y rechazadas). */
  averageDays: number | null;
}

/**
 * Cuenta las solicitudes por tipo y estado, y el tiempo promedio de resolución.
 *
 * @backend admin.requestStats
 */
export function getRequestTypeStats(): Promise<RequestTypeStats[]> {
  return apiRequest("admin.requestStats");
}

// ============================================================ Expediente del alumno

/** Resumen académico de un alumno para quien atiende sus trámites o casos. */
export interface StudentSnapshot {
  code: string;
  name: string;
  /** Correo de contacto (solo los alumnos con cuenta en la plataforma). */
  email: string | null;
  /** Perfil escolar (solo los alumnos con expediente). */
  profile: StudentProfile | null;
  generalAverage: number | null;
  semesterAverage: number | null;
  approvedCredits: number;
  requiredCredits: number;
  /** Grupos inscritos en el calendario en curso. */
  enrolledCount: number;
  /** Materias cursadas que aún no se acreditan. */
  failedPending: string[];
}

/**
 * Expediente resumido de un alumno, o `null` si el código no es de un alumno.
 *
 * @backend admin.studentSnapshot
 */
export function getStudentSnapshot(code: string): Promise<StudentSnapshot | null> {
  return orNull(apiRequest<StudentSnapshot>("admin.studentSnapshot", { params: { studentCode: code } }));
}

// ============================================================ Detección temprana

/** Alumno con señales de riesgo académico. */
export interface RiskAlert {
  studentCode: string;
  studentName: string;
  /** Motivos detectados, en texto legible. */
  reasons: string[];
  /** Folio de un caso activo del alumno, si ya se le está dando seguimiento. */
  openCaseId: string | null;
}

/**
 * Alumnos con señales de riesgo: promedio < 60 en alguna clase, dos o más
 * actividades faltantes o materias reprobadas sin acreditar. Primero los
 * que no tienen seguimiento y los que acumulan más motivos.
 *
 * @backend admin.riskAlerts
 */
export function getRiskAlerts(): Promise<RiskAlert[]> {
  return apiRequest("admin.riskAlerts");
}

// ============================================================ Casos de problemáticas

/** Caso visto desde el portal administrativo. */
export interface AdminCaseView {
  case: SchoolCase;
  studentName: string | null;
  assigneeName: string | null;
  /** La fecha compromiso ya pasó y el caso sigue sin resolverse. */
  overdue: boolean;
}

/**
 * Todos los casos en orden de atención: primero los activos, luego por
 * prioridad (urgente → baja) y, a igual prioridad, el de actividad más reciente.
 *
 * @backend admin.cases
 */
export const getCases = cache(() => apiRequest<AdminCaseView[]>("admin.cases"));

/**
 * Un caso por folio, o `null` si no existe.
 *
 * @backend admin.case
 */
export function getCase(id: string): Promise<AdminCaseView | null> {
  return orNull(apiRequest<AdminCaseView>("admin.case", { params: { caseId: id } }));
}

/**
 * Casos de un alumno (para su expediente).
 *
 * @backend admin.cases
 */
export function getCasesOfStudent(code: string): Promise<AdminCaseView[]> {
  return apiRequest("admin.cases", { query: { studentCode: code } });
}

// ============================================================ Actividad reciente

/** Un movimiento reciente en solicitudes o casos. */
export interface ActivityItem {
  at: string;
  by: string;
  text: string;
  href: string;
}

/**
 * Últimos movimientos de solicitudes y casos, del más reciente al más antiguo.
 *
 * @backend admin.activity
 */
export function getRecentActivity(limit: number): Promise<ActivityItem[]> {
  return apiRequest("admin.activity", { query: { limit } });
}

// ============================================================ Oferta académica y registro

/**
 * Oferta del calendario: cada grupo con profesor, cupo, inscritos, lugares
 * liberados, respuesta del profesor y su última propuesta de horario.
 *
 * @backend admin.groups
 */
export const getAdminGroups = cache(() => apiRequest<AdminGroupView[]>("admin.groups"));

/**
 * Un grupo de la oferta, o `null` si no existe en el calendario.
 *
 * @backend admin.groups
 */
export async function getAdminGroup(id: string): Promise<AdminGroupView | null> {
  return (await getAdminGroups()).find((v) => v.group.id === id) ?? null;
}

/**
 * Profesores que se pueden asignar a un grupo.
 *
 * @backend admin.professors
 */
export const getProfessorOptions = cache(() => apiRequest<ProfessorOption[]>("admin.professors"));

/**
 * Materias de la malla para crear grupos, por semestre y nombre.
 *
 * @backend catalog.curriculum
 */
export async function getCourseOptions(): Promise<Course[]> {
  const { courses } = await getCurriculum();
  return [...courses].sort((a, b) => a.semester - b.semester || a.name.localeCompare(b.name, "es"));
}

/**
 * Periodos de registro con sus lugares y la lista de turnos.
 *
 * @backend admin.registration
 */
export function getAdminRegistration(): Promise<AdminRegistrationView> {
  return apiRequest("admin.registration");
}

/**
 * Alumnos que adeudan materias o no están activos.
 *
 * @backend admin.standing
 */
export function getAdminStanding(): Promise<StandingRow[]> {
  return apiRequest("admin.standing");
}

/**
 * Importes, totales y órdenes de colegiatura del calendario.
 *
 * @backend admin.tuition
 */
export function getAdminTuition(status: string, q: string): Promise<AdminTuitionView> {
  return apiRequest("admin.tuition", { query: { status: status || undefined, q: q || undefined } });
}

/**
 * Temas habilitados de casos, por área.
 *
 * @backend catalog.caseTopics
 */
export function getCaseTopics(): Promise<Record<CaseCategory, string[]>> {
  return apiRequest("catalog.caseTopics");
}

/**
 * Noticias del inicio de sesión, incluidas las ocultas.
 *
 * @backend admin.news
 */
export function getAdminNews(): Promise<NewsItem[]> {
  return apiRequest("admin.news");
}
