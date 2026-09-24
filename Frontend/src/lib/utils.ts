/**
 * Utilidades generales.
 *
 * `cn` combina clases de Tailwind de forma condicional y resuelve conflictos
 * (p. ej. `cn("px-2", "px-4")` → `"px-4"`). Proviene del paquete oficial `cn`
 * de shadcn, reemplazo directo de `clsx` + `tailwind-merge`.
 */
export { cn } from "cn";

/**
 * Obtiene las iniciales (máximo 2) de un nombre para mostrarlas en avatares.
 * Ejemplo: "Ana María López" → "AM".
 */
export function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}
