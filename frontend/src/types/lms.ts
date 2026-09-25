/**
 * Tipos del aula virtual (LMS): tareas, entregas, avisos y archivos.
 */

/**
 * Modalidad de una tarea:
 *  - online: el alumno sube archivos desde la plataforma.
 *  - presencial: se realiza en el aula; el profesor solo registra la calificación.
 */
export type TaskMode = "online" | "presencial";

/** Categoría de evaluación (agrupa tareas en la tabla de calificaciones). */
export type TaskCategory = "Tarea" | "Práctica" | "Examen" | "Proyecto" | "Participación";

/** Archivo adjunto (plantilla del profesor o archivo entregado por el alumno). */
export interface FileAttachment {
  /** Identificador; con él se descarga el archivo desde `/api/archivos/[id]` (con control de acceso). */
  id: string;
  name: string;
  /** Tamaño en bytes. */
  size: number;
  /** Tipo MIME, p. ej. "application/pdf". */
  mimeType: string;
}

/** Actividad evaluable publicada por el profesor. */
export interface Task {
  id: string;
  classId: string;
  title: string;
  /** Instrucciones (texto plano; los saltos de línea se respetan al mostrarlo). */
  description: string;
  mode: TaskMode;
  category: TaskCategory;
  /** Ponderación: porcentaje de la calificación final que representa (0-100). */
  weight: number;
  /** Fecha límite (ISO 8601). */
  dueAt: string;
  /** Fecha de publicación (ISO 8601). */
  createdAt: string;
  /** Plantillas o material de apoyo adjuntos por el profesor. */
  attachments: FileAttachment[];
}

/**
 * Entrega de un alumno para una tarea. Solo existe cuando hubo alguna
 * interacción: el alumno entregó o el profesor calificó.
 */
export interface Submission {
  taskId: string;
  studentCode: string;
  /** Archivos entregados (metadatos; el contenido se guarda aparte y se descarga por `/api/archivos/[id]`). */
  files: FileAttachment[];
  /** Comentario privado del alumno al entregar. */
  comment?: string;
  /** Fecha de entrega (ISO). `undefined` si no ha entregado (p. ej. tarea presencial). */
  submittedAt?: string;
  /** Calificación 0-100 asignada por el profesor. */
  grade?: number;
  /** Retroalimentación del profesor. */
  feedback?: string;
  gradedAt?: string;
}

/** Aviso publicado en el tablón de una clase. */
export interface Announcement {
  id: string;
  classId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

/**
 * Estado de una tarea desde el punto de vista del alumno (derivado, no se guarda):
 *  - pendiente: aún no entrega y la fecha límite no ha pasado.
 *  - faltante: no entregó y la fecha límite ya pasó.
 *  - entregada: entregó a tiempo; espera calificación.
 *  - entregada-tarde: entregó después de la fecha límite; espera calificación.
 *  - calificada: el profesor ya asignó calificación.
 *  - presencial: actividad presencial aún sin calificar.
 */
export type StudentTaskStatus =
  | "pendiente"
  | "faltante"
  | "entregada"
  | "entregada-tarde"
  | "calificada"
  | "presencial";
