/**
 * Rutas de la aplicación y reglas de acceso por rol.
 *
 * Todas las URLs se definen aquí para evitar "strings mágicos" dispersos en
 * el código. Este archivo no depende de APIs de servidor ni de cliente, así
 * que lo pueden usar tanto el proxy como los componentes.
 */
import { ROLES, type Role } from "@/types/roles";

/**
 * Mapa de rutas principales. `as const` fija los valores como literales para
 * que TypeScript detecte rutas mal escritas.
 */
export const ROUTES = {
  /** Raíz: redirige al login o al dashboard según haya sesión. */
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

/**
 * Indica qué rol se requiere para visitar una ruta, o `null` si la ruta no
 * pertenece a ningún portal protegido.
 * Ejemplo: "/alumno/clases" → "alumno"; "/login" → null.
 */
export function requiredRoleForPath(pathname: string): Role | null {
  return (
    ROLES.find((role) => {
      const base = dashboardPathFor(role);
      // Coincide con la raíz exacta o con cualquier subruta ("/admin" o "/admin/...").
      // Se exige la "/" para que "/administracion" no se confunda con "/admin".
      return pathname === base || pathname.startsWith(`${base}/`);
    }) ?? null
  );
}

/**
 * Valida el destino al que se regresa al usuario tras iniciar sesión (el
 * parámetro `?next=`). Solo se acepta si es una ruta interna de un portal al
 * que el usuario tiene acceso. Esto evita redirecciones abiertas
 * (p. ej. `?next=//sitio-malicioso.com`) y rutas de roles ajenos.
 *
 * @returns la ruta validada, o el dashboard del rol principal si no es válida.
 */
export function resolvePostLoginPath(next: string | null | undefined, roles: Role[]): string {
  const fallback = dashboardPathFor(roles[0]);
  // Debe empezar con una sola "/" (ruta relativa al sitio, no a otro dominio).
  // También se rechaza "/\": algunos navegadores lo interpretan como "//".
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  const required = requiredRoleForPath(next);
  return required && roles.includes(required) ? next : fallback;
}
