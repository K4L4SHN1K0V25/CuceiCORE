/**
 * Servicios de lectura del portal administrativo.
 *
 * El personal administrativo (Control Escolar, Coordinación) ve TODAS las
 * solicitudes de trámites y todos los casos de problemáticas, a diferencia
 * del alumno y del profesor, que solo ven lo suyo. Estas funciones combinan
 * la base simulada (`mocks/db`) con las semillas estáticas (kardex, malla,
 * oferta) y devuelven "vistas" listas para pintar.
 *
 * Los cálculos académicos (promedios, créditos, estado de materias) reutilizan
 * los servicios del alumno, así las tres vistas muestran las mismas cifras.
 *
 * `server-only`: se ejecutan exclusivamente en el servidor.
 */
import "server-only";

import { CASE_EVENT_LABELS, CASE_PRIORITY } from "@/config/cases";
import { CONSTANCIA_KINDS, REQUEST_STATUS, REQUEST_TYPE_ORDER, REQUEST_TYPES } from "@/config/request-types";
import { average } from "@/lib/academic";
import { businessDaysBetween, formatGrade } from "@/lib/format";
import { getDb } from "@/mocks/db";
import { offeringFor } from "@/mocks/data/offering";
import { MOCK_USERS } from "@/mocks/users";
import {
  getAltaOptions,
  getCourse,
  getKardexView,
  getStudentClasses,
  getStudentProfile,
  getStudentTasks,
  offeredSeatsLeft,
  semesterAverage,
} from "@/services/student";
import { getStudentDirectory, getStudentName } from "@/services/teacher";
import type { ClassSession, Course, StudentProfile } from "@/types/academic";
import type { SchoolCase } from "@/types/cases";
import type { RequestDetails, RequestType, StudentRequest } from "@/types/requests";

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
export function getStaffOptions(): StaffMember[] {
  return MOCK_USERS.filter((u) => u.roles.includes("admin"))
    .map((u) => ({ code: u.code, name: u.name, department: u.department }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/**
 * Nombre de un integrante del personal, o `null` si el código no es de un administrativo.
 *
 * @backend catalog.staff
 */
export function getStaffName(code: string | null): string | null {
  if (!code) return null;
  return getStaffOptions().find((s) => s.code === code)?.name ?? null;
}

// ============================================================ Solicitudes de trámites

/** Solicitud vista desde el portal administrativo, con datos de seguimiento. */
export interface AdminRequestView {
  request: StudentRequest;
  studentName: string;
  /** Nombre del trámite ("Constancia", "Alta de materia"…). */
  typeTitle: string;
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

/**
 * Resumen en una línea de los datos de una solicitud (para listas y tablas).
 *
 * @backend local — cálculo sobre datos ya obtenidos; no requiere endpoint.
 */
export function requestSummary(details: RequestDetails): string {
  switch (details.type) {
    case "constancia":
      return `${CONSTANCIA_KINDS[details.kind]} · ${details.purpose}`;
    case "kardex-certificado":
      return `${details.copies} ${details.copies === 1 ? "copia" : "copias"} · ${details.purpose}`;
    case "alta-materia":
    case "baja-materia":
      return `${getCourse(details.courseKey).name} · NRC ${details.groupId}`;
  }
}

/**
 * ¿La solicitud sigue esperando una resolución?
 *
 * @backend local — cálculo sobre datos ya obtenidos; no requiere endpoint.
 */
export function isActiveRequest(request: StudentRequest): boolean {
  return request.status === "enviada" || request.status === "en-revision";
}

/** Arma la vista administrativa de una solicitud. */
function buildRequestView(request: StudentRequest, now: Date): AdminRequestView {
  const info = REQUEST_TYPES[request.details.type];
  const isActive = isActiveRequest(request);
  // La fecha de cierre es la del último evento cuando la solicitud ya terminó.
  const closedAt = isActive ? null : (request.history.at(-1)?.at ?? null);
  const businessDays = businessDaysBetween(request.createdAt, closedAt ? new Date(closedAt) : now);
  return {
    request,
    studentName: getStudentName(request.studentCode),
    typeTitle: info.title,
    summary: requestSummary(request.details),
    area: info.area,
    isActive,
    businessDays,
    processingDays: info.processingDays,
    overdue: isActive && businessDays > info.processingDays,
    closedAt,
  };
}

/**
 * Todas las solicitudes, de la más reciente a la más antigua.
 *
 * @backend admin.requests
 */
export function getAdminRequests(): AdminRequestView[] {
  const now = new Date();
  return [...getDb().requests]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => buildRequestView(r, now));
}

/**
 * Una solicitud por folio, o `null` si no existe.
 *
 * @backend admin.request
 */
export function getAdminRequest(id: string): AdminRequestView | null {
  const request = getDb().requests.find((r) => r.id === id);
  return request ? buildRequestView(request, new Date()) : null;
}

/**
 * Solicitudes activas, de la más antigua a la más reciente (orden de atención).
 *
 * @backend admin.requests
 */
export function getRequestQueue(): AdminRequestView[] {
  return getAdminRequests()
    .filter((v) => v.isActive)
    .reverse();
}

/**
 * Solicitudes de un alumno (para el expediente en el detalle de una solicitud o un caso).
 *
 * @backend admin.requests
 */
export function getRequestsOfStudent(code: string): AdminRequestView[] {
  return getAdminRequests().filter((v) => v.request.studentCode === code);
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
export function getRequestTypeStats(): RequestTypeStats[] {
  const views = getAdminRequests();
  return REQUEST_TYPE_ORDER.map((type) => {
    const ofType = views.filter((v) => v.request.details.type === type);
    const resolved = ofType.filter((v) => v.request.status === "aprobada" || v.request.status === "rechazada");
    return {
      type,
      title: REQUEST_TYPES[type].title,
      active: ofType.filter((v) => v.isActive).length,
      approved: ofType.filter((v) => v.request.status === "aprobada").length,
      rejected: ofType.filter((v) => v.request.status === "rechazada").length,
      averageDays: average(resolved.map((v) => v.businessDays)),
    };
  });
}

// ============================================================ Validación de altas y bajas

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

/**
 * Revisa si un alta o una baja todavía se puede aplicar. Entre que el alumno
 * envía la solicitud y que se resuelve pueden cambiar las cosas (se llena el
 * grupo, se aprueba otra alta que choca, el alumno ya no está inscrito…), por
 * eso se valida de nuevo al momento de aprobar. Devuelve `null` para trámites
 * que no son altas ni bajas.
 *
 * @backend admin.request
 */
export function getEnrollmentCheck(request: StudentRequest): EnrollmentCheck | null {
  const details = request.details;
  const code = request.studentCode;

  if (details.type === "alta-materia") {
    const course = getCourse(details.courseKey);
    const offered = offeringFor(details.courseKey).find((g) => g.id === details.groupId);
    // `getAltaOptions` ya aplica las reglas del alumno: materia disponible o
    // reprobada, lugares restantes y traslapes con su horario actual.
    const option = getAltaOptions(code)
      .find((o) => o.course.key === details.courseKey)
      ?.groups.find((g) => g.id === details.groupId);
    const seatsLeft = offered ? offeredSeatsLeft(offered) : 0;
    const checks = [
      { label: "El grupo sigue en la oferta del calendario", ok: !!offered },
      { label: "La materia no está aprobada ni inscrita y cumple prerrequisitos", ok: !!option },
      { label: "El grupo tiene lugares disponibles", ok: seatsLeft > 0 },
      { label: "No se traslapa con el horario actual del alumno", ok: !!option && !option.conflict },
    ];
    return {
      kind: "alta",
      course,
      section: offered?.section ?? "—",
      groupId: details.groupId,
      professorName: offered?.professorName ?? "—",
      sessions: offered?.sessions ?? [],
      seatsLeft,
      checks,
      canApply: checks.every((c) => c.ok),
    };
  }

  if (details.type === "baja-materia") {
    const group = getDb().classes.find((g) => g.id === details.groupId);
    const checks = [
      { label: "El grupo existe en el calendario en curso", ok: !!group },
      { label: "El alumno sigue inscrito en el grupo", ok: !!group?.studentCodes.includes(code) },
    ];
    return {
      kind: "baja",
      course: getCourse(details.courseKey),
      section: group?.section ?? "—",
      groupId: details.groupId,
      professorName: group?.professorName ?? "—",
      sessions: group?.sessions ?? [],
      seatsLeft: null,
      checks,
      canApply: checks.every((c) => c.ok),
    };
  }

  return null;
}

// ============================================================ Expediente del alumno

/** Resumen académico de un alumno para quien atiende sus trámites o casos. */
export interface StudentSnapshot {
  code: string;
  name: string;
  /** Correo de contacto (solo los alumnos con cuenta en la plataforma). */
  email: string | null;
  /** Perfil escolar (solo los alumnos con expediente en la simulación). */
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
 * Expediente resumido de un alumno, o `null` si el código no está en el directorio.
 *
 * @backend admin.studentSnapshot
 */
export function getStudentSnapshot(code: string): StudentSnapshot | null {
  if (!getStudentDirectory().some((s) => s.code === code)) return null;
  const kardex = getKardexView(code);
  const classes = getStudentClasses(code);
  // Materias con algún intento reprobado y sin calificación aprobatoria.
  const rows = kardex.calendars.flatMap((c) => c.rows);
  const approved = new Set(rows.filter((r) => r.passed).map((r) => r.course.key));
  const failedPending = [...new Set(rows.filter((r) => !approved.has(r.course.key)).map((r) => r.course.name))];

  return {
    code,
    name: getStudentName(code),
    email: MOCK_USERS.find((u) => u.code === code)?.email ?? null,
    profile: getStudentProfile(code),
    generalAverage: kardex.generalAverage,
    semesterAverage: semesterAverage(classes),
    approvedCredits: kardex.approvedCredits,
    requiredCredits: kardex.requiredCredits,
    enrolledCount: classes.length,
    failedPending,
  };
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

/** Número de actividades faltantes a partir del cual se genera una alerta. */
const MISSING_THRESHOLD = 2;

/**
 * Recorre a todos los alumnos del directorio y detecta señales de riesgo:
 *  - Promedio actual reprobatorio (< 60) en alguna clase del calendario.
 *  - Dos o más actividades faltantes (vencidas sin entregar).
 *  - Materias reprobadas en el kardex que aún no se acreditan.
 * Los datos salen de las mismas funciones que usan el alumno y el profesor,
 * así una calificación que asienta un profesor cambia la alerta al instante.
 *
 * @backend admin.riskAlerts
 */
export function getRiskAlerts(): RiskAlert[] {
  const cases = getDb().cases;
  const alerts: RiskAlert[] = [];

  for (const { code, name } of getStudentDirectory()) {
    const reasons: string[] = [];
    for (const c of getStudentClasses(code)) {
      if (c.grades.currentAverage !== null && c.grades.currentAverage < 60) {
        reasons.push(`Promedio de ${formatGrade(c.grades.currentAverage)} en ${c.course.name}`);
      }
    }
    const missing = getStudentTasks(code).filter((t) => t.status === "faltante").length;
    if (missing >= MISSING_THRESHOLD) reasons.push(`${missing} actividades faltantes en el calendario`);
    const snapshot = getStudentSnapshot(code);
    for (const course of snapshot?.failedPending ?? []) reasons.push(`Reprobada sin acreditar: ${course}`);

    if (reasons.length > 0) {
      const openCase = cases.find((k) => k.studentCode === code && k.status !== "resuelto");
      alerts.push({ studentCode: code, studentName: name, reasons, openCaseId: openCase?.id ?? null });
    }
  }
  // Primero los que aún no tienen seguimiento y los que acumulan más motivos.
  return alerts.sort((a, b) => Number(!!a.openCaseId) - Number(!!b.openCaseId) || b.reasons.length - a.reasons.length);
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

/** Arma la vista de un caso con los nombres resueltos. */
function buildCaseView(c: SchoolCase, now: Date): AdminCaseView {
  return {
    case: c,
    studentName: c.studentCode ? getStudentName(c.studentCode) : null,
    assigneeName: getStaffName(c.assigneeCode),
    overdue: c.status !== "resuelto" && c.dueAt !== null && new Date(c.dueAt) < now,
  };
}

/**
 * Todos los casos en orden de atención: primero los activos, luego por
 * prioridad (urgente → baja) y, a igual prioridad, el de actividad más reciente.
 *
 * @backend admin.cases
 */
export function getCases(): AdminCaseView[] {
  const now = new Date();
  return [...getDb().cases]
    .sort(
      (a, b) =>
        Number(a.status === "resuelto") - Number(b.status === "resuelto") ||
        CASE_PRIORITY[b.priority].weight - CASE_PRIORITY[a.priority].weight ||
        b.updatedAt.localeCompare(a.updatedAt),
    )
    .map((c) => buildCaseView(c, now));
}

/**
 * Un caso por folio, o `null` si no existe.
 *
 * @backend admin.case
 */
export function getCase(id: string): AdminCaseView | null {
  const found = getDb().cases.find((c) => c.id === id);
  return found ? buildCaseView(found, new Date()) : null;
}

/**
 * Casos de un alumno (para su expediente).
 *
 * @backend admin.cases
 */
export function getCasesOfStudent(code: string): AdminCaseView[] {
  return getCases().filter((v) => v.case.studentCode === code);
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
export function getRecentActivity(limit: number): ActivityItem[] {
  const db = getDb();
  const fromRequests = db.requests.flatMap((r) =>
    r.history.map((e) => ({
      at: e.at,
      by: e.by,
      text: `${REQUEST_TYPES[r.details.type].title} ${r.id}: ${REQUEST_STATUS[e.status].label.toLowerCase()}`,
      href: `/admin/solicitudes/${r.id}`,
    })),
  );
  const fromCases = db.cases.flatMap((c) =>
    c.log.map((e) => ({
      at: e.at,
      by: e.by,
      text: `${CASE_EVENT_LABELS[e.kind]} en ${c.id}`,
      href: `/admin/problematicas/${c.id}`,
    })),
  );
  return [...fromRequests, ...fromCases].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
