/**
 * Catálogo de trámites que puede solicitar un alumno.
 *
 * Centraliza textos, costos y tiempos de respuesta de cada trámite para que
 * el listado, el formulario y el detalle muestren la misma información.
 * Los costos y plazos son ilustrativos.
 */
import type { LucideIcon } from "lucide-react";
import { FileBadge, FileMinus, FilePlus, ScrollText } from "lucide-react";

import type { ConstanciaKind, RequestStatus, RequestType } from "@/types/requests";

interface RequestTypeInfo {
  title: string;
  description: string;
  icon: LucideIcon;
  /** Costo en MXN (0 = sin costo). */
  cost: number;
  /** Días hábiles estimados de respuesta. */
  processingDays: number;
  /** Área administrativa que resuelve el trámite. */
  area: string;
}

/** Información de cada trámite, indexada por su tipo. */
export const REQUEST_TYPES: Record<RequestType, RequestTypeInfo> = {
  constancia: {
    title: "Constancia",
    description: "Constancia de estudios, de calificaciones o de horario, en formato digital o impreso.",
    icon: FileBadge,
    cost: 85,
    processingDays: 2,
    area: "Control Escolar",
  },
  "kardex-certificado": {
    title: "Kardex certificado",
    description: "Historial académico oficial con firma y sello de Control Escolar.",
    icon: ScrollText,
    cost: 180,
    processingDays: 5,
    area: "Control Escolar",
  },
  "alta-materia": {
    title: "Alta de materia",
    description: "Inscripción extemporánea a un grupo con cupo disponible.",
    icon: FilePlus,
    cost: 0,
    processingDays: 3,
    area: "Coordinación de carrera",
  },
  "baja-materia": {
    title: "Baja de materia",
    description: "Baja de una materia inscrita en el calendario en curso.",
    icon: FileMinus,
    cost: 0,
    processingDays: 3,
    area: "Coordinación de carrera",
  },
};

/** Orden en que se muestran los trámites en la interfaz. */
export const REQUEST_TYPE_ORDER: RequestType[] = ["constancia", "kardex-certificado", "alta-materia", "baja-materia"];

/** Nombres de las variantes de constancia. */
export const CONSTANCIA_KINDS: Record<ConstanciaKind, string> = {
  estudios: "Constancia de estudios",
  calificaciones: "Constancia de calificaciones",
  horario: "Constancia con horario",
};

/** Etiqueta y estilo de insignia de cada estado de solicitud. */
export const REQUEST_STATUS: Record<RequestStatus, { label: string; className: string }> = {
  enviada: { label: "Enviada", className: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  "en-revision": { label: "En revisión", className: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  aprobada: { label: "Aprobada", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  rechazada: { label: "Rechazada", className: "bg-destructive/10 text-destructive" },
  cancelada: { label: "Cancelada", className: "bg-muted text-muted-foreground" },
};

/** Propósitos frecuentes que se ofrecen en el formulario de constancias y kardex. */
export const REQUEST_PURPOSES = [
  "Trámite de beca",
  "Solicitud de empleo",
  "Servicio médico (IMSS)",
  "Descuento en transporte público",
  "Solicitud de movilidad estudiantil",
  "Trámite personal",
];
