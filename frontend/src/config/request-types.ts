/**
 * Estructura de los trámites: a qué categoría pertenece cada tipo, su ícono,
 * las opciones de cada aclaración y las etiquetas de estado.
 *
 * Título, descripción, costo, plazo y área NO están aquí: viven en
 * `adm.request_types` y se leen con `getRequestCatalog()`.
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
  RotateCcw,
  Scale,
  ScrollText,
  Stamp,
  UserX,
  Wallet,
} from "lucide-react";

import type { DocumentType, InquiryType, RequestCategory, RequestStatus, RequestType } from "@/types/requests";

/** Lo que no cambia sin cambiar el código: de qué categoría es (decide su formulario) y su ícono. */
interface RequestTypeShape {
  category: RequestCategory;
  icon: LucideIcon;
}

/** Categoría e ícono de cada trámite, indexados por su tipo (en el orden en que se muestran). */
export const REQUEST_TYPES: Record<RequestType, RequestTypeShape> = {
  // ---------------- Documentos (Solicitud de documentos y copias certificadas)
  "copia-acta": { category: "documento", icon: Stamp },
  "copia-certificado": { category: "documento", icon: Stamp },
  "copia-dictamen": { category: "documento", icon: Stamp },
  "constancia-calificaciones": { category: "documento", icon: BookOpenCheck },
  "constancia-horario": { category: "documento", icon: CalendarClock },
  "constancia-ficha": { category: "documento", icon: ClipboardList },
  "constancia-beca": { category: "documento", icon: Award },
  "constancia-estudios": { category: "documento", icon: FileBadge },
  "kardex-certificado": { category: "documento", icon: ScrollText },
  // ---------------- Solicitudes varias y aclaraciones
  "aclaracion-estatus": { category: "aclaracion", icon: CircleHelp },
  condonacion: { category: "aclaracion", icon: Wallet },
  "recuperacion-nip": { category: "aclaracion", icon: KeyRound },
  "baja-voluntaria": { category: "aclaracion", icon: UserX },
  uniqueid: { category: "aclaracion", icon: Fingerprint },
  // ---------------- Artículos del Reglamento de Evaluación y Promoción
  "articulo-33": { category: "articulo", icon: RotateCcw },
  "articulo-34": { category: "articulo", icon: FileCheck2 },
  "articulo-35": { category: "articulo", icon: Scale },
  // ---------------- Credencial
  credencial: { category: "credencial", icon: IdCard },
  // ---------------- Altas y bajas
  "alta-materia": { category: "inscripcion", icon: FilePlus },
  "baja-materia": { category: "inscripcion", icon: FileMinus },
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
  condonacion: { economica: "Situación económica", salud: "Enfermedad o accidente", familiar: "Situación familiar" },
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
    description: "Aclaración de estatus, condonación, NIP de SIIAU, baja voluntaria y UNIQUEID.",
    href: "/alumno/tramites/aclaraciones",
    icon: MessagesSquare,
  },
  articulo: {
    title: "Artículos 33, 34 y 35",
    description: "Repetir una materia, una nueva oportunidad tras una baja o la reincorporación excepcional.",
    href: "/alumno/tramites/articulos",
    icon: Scale,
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
  if (category === "articulo") return "/alumno/tramites/articulos";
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
