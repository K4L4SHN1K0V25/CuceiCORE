/**
 * Catálogos del módulo de problemáticas escolares: áreas, temas, prioridades,
 * estados y canales, con sus etiquetas y colores.
 *
 * Centralizarlos aquí mantiene iguales el listado, el formulario, el detalle
 * y la validación del servidor (que usa las mismas claves).
 */
import type { LucideIcon } from "lucide-react";
import { GraduationCap, HeartHandshake, Landmark } from "lucide-react";

import type { CaseCategory, CaseChannel, CaseEventKind, CasePriority, CaseStatus } from "@/types/cases";

interface CaseCategoryInfo {
  title: string;
  description: string;
  icon: LucideIcon;
  /** Temas frecuentes del área; el formulario los ofrece como opciones. */
  topics: string[];
}

/** Áreas que atienden problemáticas y sus temas frecuentes. */
export const CASE_CATEGORIES: Record<CaseCategory, CaseCategoryInfo> = {
  "control-escolar": {
    title: "Control escolar",
    description: "Kardex, calificaciones, expediente y adeudos.",
    icon: Landmark,
    topics: [
      "Corrección de calificación",
      "Error en kardex",
      "Actualización de datos personales",
      "Adeudo o bloqueo",
      "Revalidación o equivalencia",
    ],
  },
  coordinacion: {
    title: "Coordinación",
    description: "Horarios, grupos, carga académica y quejas sobre cursos.",
    icon: GraduationCap,
    topics: [
      "Choque de horario",
      "Cambio de grupo",
      "Carga académica excepcional",
      "Queja sobre un curso",
      "Riesgo de baja por reglamento",
    ],
  },
  tutorias: {
    title: "Tutorías",
    description: "Riesgo académico, situaciones personales y orientación.",
    icon: HeartHandshake,
    topics: ["Riesgo académico", "Seguimiento de tutoría", "Situación personal o de salud", "Orientación de trayectoria"],
  },
};

/** Orden en que se muestran las áreas. */
export const CASE_CATEGORY_ORDER: CaseCategory[] = ["control-escolar", "coordinacion", "tutorias"];

/** Etiqueta, color y peso de orden de cada prioridad (mayor peso = más urgente). */
export const CASE_PRIORITY: Record<CasePriority, { label: string; className: string; weight: number }> = {
  urgente: { label: "Urgente", className: "bg-destructive/10 text-destructive", weight: 4 },
  alta: { label: "Alta", className: "bg-amber-500/15 text-amber-800 dark:text-amber-300", weight: 3 },
  media: { label: "Media", className: "bg-sky-500/10 text-sky-800 dark:text-sky-300", weight: 2 },
  baja: { label: "Baja", className: "bg-muted text-muted-foreground", weight: 1 },
};

/** Prioridades de la más a la menos urgente (para selectores). */
export const CASE_PRIORITY_ORDER: CasePriority[] = ["urgente", "alta", "media", "baja"];

/** Etiqueta y color de cada estado de caso. */
export const CASE_STATUS: Record<CaseStatus, { label: string; className: string }> = {
  abierto: { label: "Abierto", className: "bg-sky-500/10 text-sky-800 dark:text-sky-300" },
  "en-seguimiento": { label: "En seguimiento", className: "bg-violet-500/10 text-violet-800 dark:text-violet-300" },
  resuelto: { label: "Resuelto", className: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" },
};

/** Estados en el orden del ciclo de vida. */
export const CASE_STATUS_ORDER: CaseStatus[] = ["abierto", "en-seguimiento", "resuelto"];

/** Nombre de cada canal de recepción. */
export const CASE_CHANNELS: Record<CaseChannel, string> = {
  ventanilla: "Ventanilla",
  correo: "Correo electrónico",
  profesor: "Reporte de profesor",
  tutor: "Reporte de tutor",
  deteccion: "Detección temprana (sistema)",
  alumno: "Mensaje del alumno al tutor (portal)",
};

/** Etiqueta corta de cada tipo de registro de la bitácora. */
export const CASE_EVENT_LABELS: Record<CaseEventKind, string> = {
  creacion: "Caso registrado",
  nota: "Nota de seguimiento",
  estado: "Cambio de estado",
  prioridad: "Cambio de prioridad",
  asignacion: "Asignación",
  compromiso: "Fecha compromiso",
};
