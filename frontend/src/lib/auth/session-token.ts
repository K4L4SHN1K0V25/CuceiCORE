/**
 * Verificación del token de sesión (JWT) que emite la API.
 *
 * El token lo emite la API (FastAPI, `POST /auth/login`): un JWT HS256 con
 * el código (`sub`) y los roles, firmado con el mismo `SESSION_SECRET` que
 * usa este módulo para verificarlo. Se guarda en una cookie `httpOnly`; el
 * navegador no puede alterarlo sin invalidar la firma. La revocación (logout)
 * la comprueba la API en cada petición.
 *
 * Este módulo no usa `next/headers` a propósito: así lo pueden importar tanto
 * el proxy (`src/proxy.ts`) como el código de servidor (`session.ts`).
 */
import { jwtVerify } from "jose";

import { ROLES, type Role } from "@/types/roles";

/** Nombre de la cookie que guarda el token. */
export const SESSION_COOKIE = "cuceicore_session";

/** Duración de la sesión: 8 horas (una jornada académica). */
export const SESSION_DURATION_SECONDS = 60 * 60 * 8;

/** Datos mínimos guardados en el token. No incluye datos personales ni contraseñas. */
export interface SessionPayload {
  /** Código de 9 dígitos del usuario. */
  code: string;
  /** Roles del usuario; el primero es el principal. */
  roles: Role[];
}

/**
 * Clave usada solo si no se define `SESSION_SECRET` fuera de producción
 * (p. ej. al ejecutar `npm run dev` sin archivo .env).
 */
const DEV_FALLBACK_SECRET = "cuceicore-dev-secret-no-usar-en-produccion";

/**
 * Obtiene la clave de firma como bytes. Se calcula en cada llamada (y no al
 * cargar el módulo) para que `next build` no exija la variable de entorno:
 * solo se necesita cuando el servidor está en ejecución.
 */
function getSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Falta la variable de entorno SESSION_SECRET.");
    }
    return new TextEncoder().encode(DEV_FALLBACK_SECRET);
  }
  return new TextEncoder().encode(secret);
}

/**
 * Verifica firma y expiración de un token y devuelve su payload.
 * Devuelve `null` si el token falta, fue alterado, expiró o su contenido no
 * tiene la forma esperada; nunca lanza excepciones.
 */
export async function verifySessionToken(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ["HS256"] });
    const roles = payload.roles;
    // Comprobación de forma: "sub" debe existir y "roles" debe ser una lista
    // no vacía compuesta solo de roles conocidos.
    const validRoles =
      Array.isArray(roles) &&
      roles.length > 0 &&
      roles.every((r): r is Role => ROLES.includes(r as Role));
    if (!payload.sub || !validRoles) return null;
    return { code: payload.sub, roles: roles as Role[] };
  } catch {
    // Firma inválida, token malformado o expirado.
    return null;
  }
}
