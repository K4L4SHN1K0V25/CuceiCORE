/**
 * Capa de acceso a datos (DAL) de autenticación.
 *
 * Es la verificación "definitiva" del lado del servidor. El proxy hace una
 * revisión rápida antes de cada petición, pero las páginas y layouts vuelven
 * a comprobar aquí la sesión y el rol, tal como recomienda la guía de
 * seguridad de Next.js: si el proxy se omitiera o se configurara mal, los
 * datos seguirían protegidos.
 */
import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { readSession } from "@/lib/auth/session";
import { dashboardPathFor, ROUTES } from "@/lib/routes";
import { findUserByCode } from "@/mocks/users";
import type { Role } from "@/types/roles";
import type { User } from "@/types/user";

/**
 * Devuelve el usuario de la sesión actual, o `null` si no hay sesión válida.
 *
 * `cache()` de React memoriza el resultado durante un mismo renderizado: si
 * el layout y la página lo llaman, la cookie se verifica una sola vez.
 *
 * @backend auth.me
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const session = await readSession();
  if (!session) return null;
  // Se reconstruye el usuario completo a partir del código guardado en el token.
  return findUserByCode(session.code);
});

/**
 * Exige una sesión válida con el rol indicado.
 *  - Sin sesión → redirige a "/login".
 *  - Con sesión pero sin el rol → redirige al dashboard de su rol principal.
 * Si pasa ambas comprobaciones, devuelve el usuario.
 */
export async function requireRole(role: Role): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(ROUTES.login);
  if (!user.roles.includes(role)) redirect(dashboardPathFor(user.roles[0]));
  return user;
}
