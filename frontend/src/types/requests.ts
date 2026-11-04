/**
 * Tipos del módulo de trámites (solicitudes de servicios escolares).
 */

/** Documentos con costo que se piden desde "Solicitud de documentos" (orden del catálogo). */
export type DocumentType =
  | "copia-acta"
  | "copia-certificado"
  | "copia-dictamen"
  | "constancia-calificaciones"
  | "constancia-horario"
  | "constancia-ficha"
  | "constancia-beca"
  | "constancia-estudios"
  | "kardex-certificado";

/** Solicitudes varias y aclaraciones (sin costo; el alumno elige una opción y escribe un mensaje). */
export type InquiryType = "aclaracion-estatus" | "condonacion" | "recuperacion-nip" | "baja-voluntaria" | "uniqueid";

/** Solicitudes por artículo del Reglamento General de Evaluación y Promoción de Alumnos. */
export type ArticleType = "articulo-33" | "articulo-34" | "articulo-35";

/** Trámites disponibles para el alumno. */
export type RequestType = DocumentType | InquiryType | ArticleType | "credencial" | "alta-materia" | "baja-materia";

/** Grupo de un trámite en el portal (cada uno tiene su propia página para solicitarlo). */
export type RequestCategory = "documento" | "aclaracion" | "articulo" | "credencial" | "inscripcion";

/**
 * Ciclo de vida de una solicitud:
 *   enviada → en-revision → aprobada | rechazada
 * El alumno puede cancelarla mientras siga en "enviada".
 */
export type RequestStatus = "enviada" | "en-revision" | "aprobada" | "rechazada" | "cancelada";

/** Formato de entrega de un documento. */
export type DeliveryFormat = "digital" | "impreso";

/**
 * Datos específicos de cada tipo de trámite. Es una unión discriminada por
 * `type`: TypeScript sabe qué campos existen según el tipo.
 */
export type RequestDetails =
  | {
      type: DocumentType;
      /** Para qué se requiere (beca, trabajo, IMSS…). */
      purpose: string;
      copies: number;
      format: DeliveryFormat;
    }
  | {
      type: InquiryType;
      /** Clave de la opción elegida (ver `INQUIRY_OPTIONS`). */
      option: string;
      /** Lo que el alumno explica a Control Escolar. */
      message: string;
    }
  | {
      type: ArticleType;
      /** Materias que adeudaba al solicitar (la API las toma del kardex). */
      courses: { key: string; name: string }[];
      /** Escrito del alumno. */
      message: string;
      /** Número de dictamen (artículos 34 y 35 aprobados). */
      dictamen?: string;
    }
  | {
      type: "credencial";
      /** Archivos que subió el alumno (se descargan por `/api/archivos/[id]`). */
      photoFileId: string;
      signatureFileId: string;
      idCardFileId: string;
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
  /** Comentario opcional (p. ej. motivo de rechazo o respuesta a una aclaración). */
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
  /** Referencia de pago de 30 dígitos (solo documentos con costo). */
  paymentReference?: string;
}

/** Fila del catálogo de trámites (`adm.request_types`). */
export interface RequestTypeInfo {
  type: RequestType;
  category: RequestCategory;
  title: string;
  description: string;
  /** Costo en MXN por copia (0 = sin costo). */
  cost: number;
  /** Días hábiles estimados de respuesta. */
  processingDays: number;
  /** Área que resuelve el trámite. */
  area: string;
  /** `false`: no se ofrece al alumno y la API lo rechaza. */
  isEnabled: boolean;
}

/** Catálogo completo, indexado por tipo. */
export type RequestCatalog = Record<RequestType, RequestTypeInfo>;
