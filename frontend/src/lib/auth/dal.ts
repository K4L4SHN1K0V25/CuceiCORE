/**
 * Capa de acceso a datos (DAL) de autenticación.
 *
 * Es la verificación "definitiva" del lado del servidor. El proxy hace una
 * revisión rápida antes de cada petición (solo la firma del token), pero las
 * páginas y layouts vuelven a comprobar aquí la sesión y el rol, tal como
 * recomienda la guía de seguridad de Next.js: si el proxy se omitiera o se
 * configurara mal, los datos seguirían protegidos.
 */
import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { ApiError, apiRequest } from "@/lib/api/client";
import { readSession } from "@/lib/auth/session";
import { dashboardPathFor, ROUTES } from "@/lib/routes";
import type { Role } from "@/types/roles";
import type { User } from "@/types/user";

/** Login con la marca de sesión expirada: el proxy borra la cookie al verla. */
const EXPIRED_LOGIN = `${ROUTES.login}?expirada=1`;

/**
 * Devuelve el usuario de la sesión actual, o `null` si no hay sesión válida.
 * Además de la firma (que revisa `readSession`), la API confirma que el token
 * no fue revocado y reconstruye el usuario, así un cambio de roles se ve al momento.
 *
 * `cache()` de React memoriza el resultado durante un mismo renderizado: si
 * el layout y la página lo llaman, la API se consulta una sola vez.
 *
 * @backend auth.me
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  if (!(await readSession())) return null;
  try {
    return await apiRequest<User>("auth.me");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

/**
 * Exige una sesión válida con el rol indicado.
 *  - Sin sesión → redirige a "/login" (con la marca de expirada si había cookie,
 *    para que el proxy la borre y no se forme un ciclo de redirecciones).
 *  - Con sesión pero sin el rol → redirige al dashboard de su rol principal.
 * Si pasa ambas comprobaciones, devuelve el usuario.
 */
export async function requireRole(role: Role): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect((await readSession()) ? EXPIRED_LOGIN : ROUTES.login);
  if (!user.roles.includes(role)) redirect(dashboardPathFor(user.roles[0]));
  return user;
}
