/**
 * Paleta de portadas de las clases del aula virtual.
 *
 * Las clases de Tailwind se escriben completas (no se construyen con
 * plantillas de texto) porque Tailwind solo genera el CSS de las clases que
 * encuentra literalmente en el código.
 */
import type { ClassColor } from "@/types/academic";

interface ClassColorStyle {
  /** Fondo degradado de la portada. */
  cover: string;
  /** Color de acento para íconos y bordes. */
  accent: string;
}

/** Estilos de cada color de portada, indexados por la clave guardada en `ClassGroup.lms.color`. */
export const CLASS_COLORS: Record<ClassColor, ClassColorStyle> = {
  blue: { cover: "bg-gradient-to-br from-blue-600 to-indigo-700", accent: "text-blue-600 dark:text-blue-400" },
  emerald: { cover: "bg-gradient-to-br from-emerald-600 to-teal-700", accent: "text-emerald-600 dark:text-emerald-400" },
  violet: { cover: "bg-gradient-to-br from-violet-600 to-purple-700", accent: "text-violet-600 dark:text-violet-400" },
  amber: { cover: "bg-gradient-to-br from-amber-500 to-orange-600", accent: "text-amber-600 dark:text-amber-400" },
  rose: { cover: "bg-gradient-to-br from-rose-500 to-pink-700", accent: "text-rose-600 dark:text-rose-400" },
  cyan: { cover: "bg-gradient-to-br from-cyan-600 to-sky-700", accent: "text-cyan-600 dark:text-cyan-400" },
};
