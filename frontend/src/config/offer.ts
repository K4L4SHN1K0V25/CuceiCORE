/**
 * Textos y tonos de los estados de la oferta y el registro (Fase 10), para
 * que los tres portales los muestren igual.
 */
import type { ChipTone } from "@/components/portal/ui/primitives";
import type { AssignmentStatus, WindowStatus } from "@/types/offer";

/** Respuesta del profesor a un grupo asignado. */
export const ASSIGNMENT_STATUS: Record<AssignmentStatus, { label: string; tone: ChipTone }> = {
  pendiente: { label: "Por aceptar", tone: "amber" },
  aceptada: { label: "Aceptado", tone: "green" },
  propuesta: { label: "Propuso otro horario", tone: "violet" },
};

/** Estado de un periodo de registro. */
export const WINDOW_STATUS: Record<WindowStatus, { label: string; tone: ChipTone }> = {
  programado: { label: "Programado", tone: "blue" },
  abierto: { label: "Abierto", tone: "green" },
  cerrado: { label: "Cerrado", tone: "neutral" },
};
