/**
 * Tipos de la situación escolar (artículos 33, 34 y 35) y de la colegiatura.
 * Espejo de lo que responden `/me/standing`, `/me/tuition`, `/admin/standing`
 * y `/admin/tuition` en la API.
 */
import type { StudentProfile } from "@/types/academic";
import type { ArticleType } from "@/types/requests";

/** Situación escolar del alumno. */
export type StudentStatus = StudentProfile["status"];

/** Materia reprobada sin acreditar. */
export interface OwedCourse {
  key: string;
  name: string;
}

/** Cambio de la situación escolar, con quién y por qué. */
export interface StatusEvent {
  previousStatus: StudentStatus;
  status: StudentStatus;
  at: string;
  by: string;
  note: string;
  /** Folio de la solicitud que lo originó; `undefined` si fue un cambio directo. */
  requestId: string | null;
}

/** Situación del alumno y qué puede pedir (`/me/standing`). */
export interface AcademicStanding {
  status: StudentStatus;
  owed: OwedCourse[];
  articles: {
    type: ArticleType;
    /** Por qué no puede pedirlo; `null` si puede. */
    block: string | null;
    activeRequestId: string | null;
  }[];
  history: StatusEvent[];
}

/** Renglón de la lista del administrativo (`/admin/standing`). */
export interface StandingRow {
  code: string;
  name: string;
  status: StudentStatus;
  owed: OwedCourse[];
  /** Situaciones a las que se puede pasar directamente. */
  transitions: StudentStatus[];
  activeRequestId: string | null;
  history: StatusEvent[];
}

/** Estado guardado de una orden de pago. */
export type TuitionStatus = "pendiente" | "por-conciliar" | "pagada" | "condonada";
/** Formas de pago; "ventanilla" solo la registra el administrativo. */
export type PaymentMethod = "tarjeta" | "transferencia" | "banco" | "ventanilla";

/** Orden de pago de un calendario. */
export interface TuitionOrder {
  id: string;
  studentCode: string;
  calendar: string;
  tuitionAmount: number;
  hologramAmount: number;
  /** Trámites con costo del calendario; cambian al pedir, cancelar o rechazar uno. */
  extras: { requestId: string; title: string; copies: number; amount: number }[];
  /** Colegiatura más trámites. */
  total: number;
  paidAmount: number;
  waivedAmount: number;
  /** Importe del pago por conciliar. */
  reportedAmount: number | null;
  /** Lo que falta por pagar. */
  balance: number;
  /** Pagado de más, p. ej. por un trámite que se rechazó después de pagarlo. */
  credit: number;
  /** La colegiatura ya está cubierta y solo se deben trámites. */
  extrasOnly: boolean;
  /** Fecha límite ("AAAA-MM-DD"). */
  dueOn: string;
  status: TuitionStatus;
  /** Sigue por pagar después de la fecha límite. */
  overdue: boolean;
  method: PaymentMethod | null;
  paidAt: string | null;
  paymentReference: string;
  history: { title: string; at: string; by: string; note: string | null }[];
}

/** Colegiatura del alumno (`/me/tuition`). */
export interface TuitionView {
  calendar: string;
  current: TuitionOrder | null;
  previous: TuitionOrder[];
}

/** Panel del administrativo (`/admin/tuition`). */
export interface AdminTuitionView {
  calendar: string;
  period: { tuitionAmount: number; hologramAmount: number; dueOn: string } | null;
  defaults: { tuitionAmount: number; hologramAmount: number };
  stats: {
    total: number;
    paid: number;
    pending: number;
    overdue: number;
    toReconcile: number;
    waived: number;
    collected: number;
    outstanding: number;
    /** Alumnos vigentes que aún no tienen orden. */
    missing: number;
  };
  orders: (TuitionOrder & { studentName: string })[];
}
