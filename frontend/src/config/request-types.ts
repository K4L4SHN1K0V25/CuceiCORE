/**
 * Catálogo de trámites que puede solicitar un alumno (al estilo SIATCE CUCEI).
 *
 * Centraliza textos, costos y tiempos de respuesta de cada trámite para que
 * el menú, los formularios y el detalle muestren la misma información. Es
 * espejo de `adm.request_types` (costos y plazos de SIATCE) y de las listas
 * de `backend/app/models/adm.py`.
 */
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  Award,
  BookOpenCheck,
  CalendarClock,
  CircleHelp,
  ClipboardList,
  FileBadge,
  FileCheck2,
  FileMinus,
  FilePlus,
  FileText,
  Fingerprint,
  IdCard,
  KeyRound,
  MessagesSquare,
  ScrollText,
  Stamp,
  UserX,
} from "lucide-react";

import type { DocumentType, InquiryType, RequestCategory, RequestStatus, RequestType } from "@/types/requests";

interface RequestTypeInfo {
  category: RequestCategory;
  title: string;
  description: string;
  icon: LucideIcon;
  /** Costo en MXN por copia (0 = sin costo). */
  cost: number;
  /** Días hábiles estimados de respuesta. */
  processingDays: number;
  /** Área administrativa que resuelve el trámite. */
  area: string;
}

const CE = "Control Escolar";
const COORD = "Coordinación de carrera";

/** Información de cada trámite, indexada por su tipo. */
export const REQUEST_TYPES: Record<RequestType, RequestTypeInfo> = {
  // ---------------- Documentos (Solicitud de documentos y copias certificadas)
  "copia-acta": {
    category: "documento", title: "Copia certificada de acta de nacimiento", icon: Stamp, cost: 91, processingDays: 3, area: CE,
    description: "Si tu acta de nacimiento está en el archivo de Control Escolar, se te entrega una copia certificada.",
  },
  "copia-certificado": {
    category: "documento", title: "Copia certificada del certificado de preparatoria", icon: Stamp, cost: 91, processingDays: 3, area: CE,
    description: "Si tu certificado de preparatoria está en el archivo de Control Escolar, se te entrega una copia certificada.",
  },
  "copia-dictamen": {
    category: "documento", title: "Copia del dictamen de acreditación", icon: Stamp, cost: 91, processingDays: 3, area: CE,
    description: "Copia del dictamen que emitió la Comisión de Acreditación y Revalidación de Estudios, si ya hiciste ese trámite.",
  },
  "constancia-calificaciones": {
    category: "documento", title: "Constancia con calificaciones", icon: BookOpenCheck, cost: 63, processingDays: 3, area: CE,
    description: "Materias cursadas y aprobadas, créditos obtenidos, ciclo en que se cursaron y promedio a la fecha.",
  },
  "constancia-horario": {
    category: "documento", title: "Constancia con horario", icon: CalendarClock, cost: 39, processingDays: 1, area: CE,
    description: "Materias, horarios y periodo del ciclo escolar en curso.",
  },
  "constancia-ficha": {
    category: "documento", title: "Constancia de ficha técnica", icon: ClipboardList, cost: 39, processingDays: 1, area: CE,
    description: "Promedio general, promedio por ciclo escolar y total de créditos obtenidos a la fecha.",
  },
  "constancia-beca": {
    category: "documento", title: "Constancia para beca", icon: Award, cost: 39, processingDays: 1, area: CE,
    description: "Hace constar que eres alumno de licenciatura con tu promedio, el del semestre anterior y tus créditos.",
  },
  "constancia-estudios": {
    category: "documento", title: "Constancia sin calificaciones", icon: FileBadge, cost: 39, processingDays: 1, area: CE,
    description: "Hace constar que eres alumno de la licenciatura, con el inicio y término del calendario vigente.",
  },
  "kardex-certificado": {
    category: "documento", title: "Kardex certificado", icon: ScrollText, cost: 39, processingDays: 1, area: CE,
    description: "Materias cursadas con calificación, créditos, ciclo y promedio, certificado por el Coordinador de Control Escolar.",
  },
  // ---------------- Solicitudes varias y aclaraciones
  "aclaracion-estatus": {
    category: "aclaracion", title: "Aclaración de estatus", icon: CircleHelp, cost: 0, processingDays: 5, area: CE,
    description: "Aclara tu situación escolar: artículo 34, baja por artículo 33, baja administrativa o egreso.",
  },
  oportunidad: {
    category: "aclaracion", title: "Solicitud de oportunidad", icon: FileCheck2, cost: 0, processingDays: 5, area: COORD,
    description: "Pide una oportunidad para continuar tus estudios por artículo 33 o 34 del Reglamento.",
  },
  "recuperacion-nip": {
    category: "aclaracion", title: "Recuperación de NIP de SIIAU", icon: KeyRound, cost: 0, processingDays: 2, area: CE,
    description: "Restablece el NIP con el que entras a SIIAU.",
  },
  "baja-voluntaria": {
    category: "aclaracion", title: "Baja voluntaria", icon: UserX, cost: 0, processingDays: 5, area: CE,
    description: "Baja temporal o definitiva de la carrera, con retiro de documentos.",
  },
  uniqueid: {
    category: "aclaracion", title: "Solicitud de UNIQUEID", icon: Fingerprint, cost: 0, processingDays: 2, area: CE,
    description: "Alta o reposición de tu UNIQUEID, la cuenta institucional de servicios en línea.",
  },
  // ---------------- Credencial
  credencial: {
    category: "credencial", title: "Credencial de alumno", icon: IdCard, cost: 0, processingDays: 10, area: CE,
    description: "Sube tu foto, firma e identificación para tramitar tu credencial.",
  },
  // ---------------- Altas y bajas
  "alta-materia": {
    category: "inscripcion", title: "Alta de materia", icon: FilePlus, cost: 0, processingDays: 3, area: COORD,
    description: "Inscripción extemporánea a un grupo con cupo disponible.",
  },
  "baja-materia": {
    category: "inscripcion", title: "Baja de materia", icon: FileMinus, cost: 0, processingDays: 3, area: COORD,
    description: "Baja de una materia inscrita en el calendario en curso.",
  },
};

/** Orden en que se muestran los trámites en la interfaz. */
export const REQUEST_TYPE_ORDER = Object.keys(REQUEST_TYPES) as RequestType[];

/** Documentos del carrito, en el orden de SIATCE. */
export const DOCUMENT_TYPES = REQUEST_TYPE_ORDER.filter((t) => REQUEST_TYPES[t].category === "documento") as DocumentType[];

/** Solicitudes varias y aclaraciones. */
export const INQUIRY_TYPES = REQUEST_TYPE_ORDER.filter((t) => REQUEST_TYPES[t].category === "aclaracion") as InquiryType[];

/** Copias certificadas: solo se entregan impresas y no generan documento descargable. */
export const CERTIFIED_COPY_TYPES: readonly DocumentType[] = ["copia-acta", "copia-certificado", "copia-dictamen"];

/** ¿Es un documento con costo (constancia, copia o kardex)? */
export function isDocumentType(type: RequestType): type is DocumentType {
  return REQUEST_TYPES[type].category === "documento";
}

/** ¿Es una solicitud varia o aclaración? */
export function isInquiryType(type: RequestType): type is InquiryType {
  return REQUEST_TYPES[type].category === "aclaracion";
}

/** ¿El trámite aprobado genera un documento que se puede ver e imprimir (constancias y kardex)? */
export function hasPrintableDocument(type: RequestType): boolean {
  return isDocumentType(type) && !CERTIFIED_COPY_TYPES.includes(type);
}

/** Archivos de la solicitud de credencial: etiqueta, indicación y tipos aceptados. */
export const CREDENTIAL_FILES: Record<"photo" | "signature" | "idCard", { label: string; hint: string; accept: string[] }> = {
  photo: { label: "Fotografía", hint: "De frente, fondo blanco, sin lentes ni gorra. JPG o PNG.", accept: ["image/jpeg", "image/png"] },
  signature: { label: "Firma", hint: "Firma en tinta negra sobre hoja blanca, escaneada o en foto. JPG o PNG.", accept: ["image/jpeg", "image/png"] },
  idCard: { label: "Identificación", hint: "INE, pasaporte o credencial de la preparatoria. JPG, PNG o PDF.", accept: ["image/jpeg", "image/png", "application/pdf"] },
};

/** Tamaño máximo de cada archivo de la credencial (igual que la API). */
export const MAX_CREDENTIAL_BYTES = 2 * 1024 * 1024;

/** Opciones de cada solicitud varia (la segunda lista de SIATCE). */
export const INQUIRY_OPTIONS: Record<InquiryType, Record<string, string>> = {
  "aclaracion-estatus": {
    "articulo-34": "Alumno en artículo 34",
    "articulo-33": "Baja por artículo 33",
    "baja-administrativa": "Baja administrativa",
    egresado: "Egresado",
  },
  oportunidad: { "articulo-33": "Por artículo 33", "articulo-34": "Por artículo 34" },
  "recuperacion-nip": { olvido: "Olvidé mi NIP", bloqueo: "Mi cuenta de SIIAU está bloqueada" },
  "baja-voluntaria": { temporal: "Baja temporal", definitiva: "Baja definitiva con retiro de documentos" },
  uniqueid: { nuevo: "Primera vez", reposicion: "Reposición o restablecimiento" },
};

/** Grupos de trámites: tarjeta del menú, página donde se solicitan y filtro del administrativo. */
export const REQUEST_CATEGORIES: Record<RequestCategory, { title: string; description: string; href: string; icon: LucideIcon }> = {
  documento: {
    title: "Solicitud de documentos",
    description: "Constancias, kardex certificado y copias certificadas. Puedes pedir varios a la vez.",
    href: "/alumno/tramites/documentos",
    icon: FileText,
  },
  aclaracion: {
    title: "Solicitudes varias y aclaraciones",
    description: "Aclaración de estatus, oportunidad, NIP de SIIAU, baja voluntaria y UNIQUEID.",
    href: "/alumno/tramites/aclaraciones",
    icon: MessagesSquare,
  },
  credencial: {
    title: "Sube tu foto y firma",
    description: "Foto, firma e identificación para tramitar tu credencial de alumno.",
    href: "/alumno/tramites/credencial",
    icon: IdCard,
  },
  inscripcion: {
    title: "Altas y bajas de materias",
    description: "Inscríbete a un grupo con cupo o da de baja una materia del calendario en curso.",
    href: "/alumno/tramites/nuevo?tipo=alta-materia",
    icon: ArrowLeftRight,
  },
};

/** Página donde se solicita un trámite (el carrito preselecciona el documento). */
export function newRequestHref(type: RequestType): string {
  const category = REQUEST_TYPES[type].category;
  if (category === "documento") return `/alumno/tramites/documentos?tipo=${type}`;
  if (category === "credencial") return "/alumno/tramites/credencial";
  return `/alumno/tramites/nuevo?tipo=${type}`;
}

/** Etiqueta y estilo de insignia de cada estado de solicitud. */
export const REQUEST_STATUS: Record<RequestStatus, { label: string; className: string }> = {
  enviada: { label: "Enviada", className: "bg-sky-500/10 text-sky-800 dark:text-sky-300" },
  "en-revision": { label: "En revisión", className: "bg-amber-500/15 text-amber-800 dark:text-amber-300" },
  aprobada: { label: "Aprobada", className: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" },
  rechazada: { label: "Rechazada", className: "bg-destructive/10 text-destructive" },
  cancelada: { label: "Cancelada", className: "bg-muted text-muted-foreground" },
};

/** Propósitos frecuentes que se ofrecen al pedir documentos. */
export const REQUEST_PURPOSES = [
  "Trámite de beca",
  "Solicitud de empleo",
  "Servicio médico (IMSS)",
  "Descuento en transporte público",
  "Solicitud de movilidad estudiantil",
  "Trámite personal",
];

/** Respuesta de Control Escolar: el comentario con que se aprobó o rechazó la solicitud. */
export function responseNote(history: { status: RequestStatus; note?: string }[]): string | undefined {
  const last = history.at(-1);
  return last && (last.status === "aprobada" || last.status === "rechazada") ? last.note : undefined;
}
