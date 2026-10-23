/**
 * Tipos del módulo de trámites (solicitudes de servicios escolares).
 */

/** Trámites disponibles para el alumno. */
export type RequestType =
  | "constancia"
  | "kardex-certificado"
  | "alta-materia"
  | "baja-materia";

/**
 * Ciclo de vida de una solicitud:
 *   enviada → en-revision → aprobada | rechazada
 * El alumno puede cancelarla mientras siga en "enviada".
 */
export type RequestStatus = "enviada" | "en-revision" | "aprobada" | "rechazada" | "cancelada";

/** Variante de constancia solicitada. */
export type ConstanciaKind = "estudios" | "calificaciones" | "horario";

/** Formato de entrega de un documento. */
export type DeliveryFormat = "digital" | "impreso";

/**
 * Datos específicos de cada tipo de trámite. Es una unión discriminada por
 * `type`: TypeScript sabe qué campos existen según el tipo.
 */
export type RequestDetails =
  | {
      type: "constancia";
      kind: ConstanciaKind;
      /** Para qué se requiere (beca, trabajo, IMSS…). */
      purpose: string;
      copies: number;
      format: DeliveryFormat;
    }
  | {
      type: "kardex-certificado";
      purpose: string;
      copies: number;
      format: DeliveryFormat;
    }
  | {
      type: "alta-materia";
      courseKey: string;
      /** NRC del grupo en el que se desea inscribir. */
      groupId: string;
      reason: string;
    }
  | {
      type: "baja-materia";
      courseKey: string;
      /** NRC del grupo del que se da de baja. */
      groupId: string;
      reason: string;
    };

/** Evento del historial de una solicitud (cambio de estado). */
export interface RequestEvent {
  status: RequestStatus;
  /** Fecha del cambio (ISO). */
  at: string;
  /** Quién realizó el cambio (nombre del alumno o del área administrativa). */
  by: string;
  /** Comentario opcional (p. ej. motivo de rechazo). */
  note?: string;
}

/** Solicitud de trámite. */
export interface StudentRequest {
  /** Folio legible, p. ej. "TR-2026-00012". */
  id: string;
  studentCode: string;
  details: RequestDetails;
  status: RequestStatus;
  createdAt: string;
  /** Historial completo, del más antiguo al más reciente. */
  history: RequestEvent[];
  /** PDF oficial que la API guardó al aprobar una constancia o un kardex (se descarga por `/api/archivos/[id]`). */
  documentFileId?: string;
}
