/**
 * Manejo de la cookie de sesión en el servidor.
 *
 * Usa la API `cookies()` de Next.js, disponible en Server Components, Server
 * Actions y Route Handlers. `server-only` impide importarlo desde el cliente.
 */
import "server-only";

import { cookies } from "next/headers";

import {
  SESSION_COOKIE,
  SESSION_DURATION_SECONDS,
  signSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/auth/session-token";

/**
 * Decide si la cookie lleva el atributo `Secure` (solo se envía por HTTPS).
 * Está activo en producción, salvo que `SESSION_COOKIE_SECURE=false`; esa
 * excepción permite probar la imagen de producción en http://localhost.
 */
function shouldUseSecureCookie(): boolean {
  return process.env.NODE_ENV === "production" && process.env.SESSION_COOKIE_SECURE !== "false";
}

/** Firma un token para el usuario y lo guarda en la cookie de sesión. */
export async function createSession(payload: SessionPayload): Promise<void> {
  const token = await signSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true, // JavaScript del navegador no puede leerla (protege contra XSS)
    secure: shouldUseSecureCookie(),
    sameSite: "lax", // No se envía en peticiones POST desde otros sitios (mitiga CSRF)
    path: "/", // Válida para toda la aplicación
    maxAge: SESSION_DURATION_SECONDS, // Coincide con la expiración del JWT
  });
}

/** Lee y verifica la cookie de sesión actual. Devuelve `null` si no hay sesión válida. */
export async function readSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value);
}

/** Elimina la cookie de sesión (cierre de sesión). */
export async function deleteSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}
