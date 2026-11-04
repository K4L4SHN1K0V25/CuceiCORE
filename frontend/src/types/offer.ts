/**
 * Tipos de la oferta académica y el registro de materias (Fase 10): grupos
 * que crea el administrativo, respuesta del profesor, periodos de registro,
 * turnos (promedio o rifa), invitaciones al aula y avisos.
 * Coinciden con lo que responde `backend/app/services/offer.py`.
 */
import type { ClassGroup, ClassSession, Course } from "@/types/academic";

/** Respuesta del profesor a un grupo asignado. */
export type AssignmentStatus = "pendiente" | "aceptada" | "propuesta";

/** Horario alterno que propuso el profesor. */
export interface GroupProposal {
  id: string;
  sessions: ClassSession[];
  note: string;
  status: "pendiente" | "aceptada" | "rechazada";
  /** Comentario del administrativo al resolverla. */
  response: string;
  createdAt: string;
  resolvedAt: string | null;
}

/** Un grupo de la oferta visto por el administrativo. */
export interface AdminGroupView {
  group: ClassGroup;
  course: Course;
  /** Profesor asignado (con o sin cuenta). */
  professor: { code: string; name: string } | null;
  capacity: number;
  enrolled: number;
  /** Lugares liberados en todos los periodos programados (tope: el cupo). */
  released: number;
  assignmentStatus: AssignmentStatus;
  lmsOpen: boolean;
  /** Última propuesta del profesor (pendiente o ya resuelta). */
  proposal: GroupProposal | null;
}

/** Profesor que se puede asignar. Sin cuenta, su grupo queda aceptado en automático. */
export interface ProfessorOption {
  code: string;
  name: string;
  hasAccount: boolean;
}

/** Estado de un periodo de registro según la hora actual. */
export type WindowStatus = "programado" | "abierto" | "cerrado";

/** Periodo de registro con los lugares que libera. */
export interface RegistrationWindowView {
  id: string;
  label: string;
  opensAt: string;
  closesAt: string;
  status: WindowStatus;
  releases: { groupId: string; courseKey: string; courseName: string; section: string; seats: number }[];
}

/** Turno de un alumno en la lista del administrativo. */
export interface TurnView {
  position: number;
  student: { code: string; name: string };
  semester: number | null;
  /** Promedio general al generar el turno; `null` = entró por rifa. */
  average: number | null;
  byRaffle: boolean;
  opensAt: string;
}

/** Periodos y turnos del calendario (`/admin/registro`). */
export interface AdminRegistrationView {
  calendar: string;
  windows: RegistrationWindowView[];
  turns: TurnView[];
}

/** Grupo que el alumno puede agendar: lugares liberados que quedan y si choca con su horario. */
export interface RegistrationGroupOption {
  id: string;
  courseKey: string;
  section: string;
  calendar: string;
  professorName: string;
  sessions: ClassSession[];
  seats: number;
  conflict: boolean;
}

/** Turno del alumno. */
export interface StudentTurn {
  position: number;
  total: number;
  average: number | null;
  byRaffle: boolean;
  opensAt: string;
}

/** Lo que ve el alumno en "Armar horario". */
export interface RegistrationView {
  /** Periodo abierto; si no hay, el próximo; si no, el último. */
  window: RegistrationWindowView | null;
  turn: StudentTurn | null;
  canRegister: boolean;
  /** Por qué aún no puede agendar (`null` si puede). */
  reason: string | null;
  offer: { course: Course; groups: RegistrationGroupOption[] }[];
  /** NRC que agendó en el registro (los puede soltar mientras siga abierto). */
  registeredIds: string[];
}

/** Invitación a un aula recién abierta. */
export interface ClassInvitation {
  group: ClassGroup;
  course: Course;
  openedAt: string;
}

/** Grupo asignado al profesor. */
export interface TeacherAssignment {
  group: ClassGroup;
  course: Course;
  capacity: number;
  enrolled: number;
  assignmentStatus: AssignmentStatus;
  lmsOpen: boolean;
  proposal: GroupProposal | null;
}

/** Asignaciones del profesor y por qué aún no puede crear tableros (`null` = ya puede). */
export interface TeacherAssignmentsView {
  items: TeacherAssignment[];
  boardBlocker: string | null;
}

/** Tipo de aviso. */
export type NotificationKind = "asignacion" | "propuesta" | "turno" | "invitacion" | "pago" | "situacion";

/** Un aviso de la campana. */
export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  read: boolean;
}

/** Avisos recientes, cuántos faltan por leer y los correos sin leer (contador del menú). */
export interface NotificationsView {
  unread: number;
  mailUnread: number;
  items: NotificationItem[];
}
