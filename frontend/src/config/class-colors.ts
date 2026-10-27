/**
 * Colores de identificación de cada clase (aula virtual, horario, listas).
 *
 * Sin degradados: el color identifica la materia con una franja, un punto o
 * un tinte suave, y el texto va siempre en tinta (foreground) para leerse
 * igual en todas las materias. Tonos 700 en claro / 400 en oscuro para que
 * la franja contraste con el papel y con la pizarra.
 *
 * Las clases de Tailwind se escriben completas (no se construyen con
 * plantillas de texto) porque Tailwind solo genera el CSS de las clases que
 * encuentra literalmente en el código.
 */
import type { ClassColor } from "@/types/academic";

interface ClassColorStyle {
  /** Relleno sólido: franjas, puntos y muestras de color. */
  cover: string;
  /** Tinte de fondo suave para bloques (horario, portada del aula). */
  tint: string;
  /** Color de borde (franja izquierda o superior). */
  border: string;
  /** Color de texto/ícono de acento. */
  accent: string;
}

/** Estilos de cada color, indexados por la clave guardada en `ClassGroup.lms.color`. */
export const CLASS_COLORS: Record<ClassColor, ClassColorStyle> = {
  blue: { cover: "bg-blue-700 dark:bg-blue-400", tint: "bg-blue-700/8 dark:bg-blue-400/12", border: "border-blue-700 dark:border-blue-400", accent: "text-blue-800 dark:text-blue-300" },
  emerald: { cover: "bg-emerald-700 dark:bg-emerald-400", tint: "bg-emerald-700/8 dark:bg-emerald-400/12", border: "border-emerald-700 dark:border-emerald-400", accent: "text-emerald-800 dark:text-emerald-300" },
  violet: { cover: "bg-violet-700 dark:bg-violet-400", tint: "bg-violet-700/8 dark:bg-violet-400/12", border: "border-violet-700 dark:border-violet-400", accent: "text-violet-800 dark:text-violet-300" },
  amber: { cover: "bg-amber-600 dark:bg-amber-400", tint: "bg-amber-600/10 dark:bg-amber-400/12", border: "border-amber-600 dark:border-amber-400", accent: "text-amber-800 dark:text-amber-300" },
  rose: { cover: "bg-rose-700 dark:bg-rose-400", tint: "bg-rose-700/8 dark:bg-rose-400/12", border: "border-rose-700 dark:border-rose-400", accent: "text-rose-800 dark:text-rose-300" },
  cyan: { cover: "bg-cyan-700 dark:bg-cyan-400", tint: "bg-cyan-700/8 dark:bg-cyan-400/12", border: "border-cyan-700 dark:border-cyan-400", accent: "text-cyan-700 dark:text-cyan-300" },
};
