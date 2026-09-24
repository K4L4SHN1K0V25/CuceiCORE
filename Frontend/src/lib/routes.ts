/**
 * Rutas de la aplicación.
 *
 * Todas las URLs se definen aquí para evitar "strings mágicos" dispersos en
 * el código. Si una ruta cambia, basta con modificarla en este archivo.
 */
import type { Role } from "@/types/roles";

/**
 * Mapa de rutas principales. `as const` fija los valores como literales para
 * que TypeScript detecte rutas mal escritas.
 */
export const ROUTES = {
  /** Raíz: redirige al login (ver `src/app/page.tsx`). */
  home: "/",
  /** Pantalla única de inicio de sesión. */
  login: "/login",
  /** Dashboards principales de cada rol. */
  alumno: "/alumno",
  profesor: "/profesor",
  admin: "/admin",
} as const;

/**
 * Devuelve la ruta del dashboard correspondiente a un rol.
 * Como las claves de `ROUTES` coinciden con los valores de `Role`, basta con
 * indexar el objeto con el rol. Ejemplo: `dashboardPathFor("admin")` → "/admin".
 */
export function dashboardPathFor(role: Role): string {
  return ROUTES[role];
}
