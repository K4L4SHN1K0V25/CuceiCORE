/**
 * Tipos de dominio relacionados con los roles del sistema.
 *
 * CuceiCORE maneja tres vistas principales. Un mismo usuario puede tener
 * más de un rol (p. ej. un profesor con permisos administrativos), por eso
 * el tipo `Role` se usa normalmente dentro de un arreglo en el usuario.
 */

/** Identificador interno de cada rol. Se usa también como segmento de URL. */
export type Role = "alumno" | "profesor" | "admin";

/** Lista ordenada de todos los roles, útil para iterar en la UI. */
export const ROLES: readonly Role[] = ["alumno", "profesor", "admin"] as const;

/** Etiquetas legibles en español para mostrar cada rol en la interfaz. */
export const ROLE_LABELS: Record<Role, string> = {
  alumno: "Alumno",
  profesor: "Profesor",
  admin: "Administrativo",
};
