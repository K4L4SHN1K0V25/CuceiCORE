/**
 * Firma y verificación del token de sesión (JWT).
 *
 * La sesión es "sin estado": todo lo necesario (código y roles) viaja dentro
 * de un JWT firmado con HMAC-SHA256 y guardado en una cookie. Como la firma
 * depende de una clave secreta que solo conoce el servidor, el navegador
 * puede leer el token pero no alterarlo sin invalidarlo.
 *
 * Este módulo no usa `next/headers` a propósito: así lo pueden importar tanto
 * el proxy (`src/proxy.ts`) como el código de servidor (`session.ts`).
 */
import { jwtVerify, SignJWT } from "jose";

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

/** Crea y firma un token con el payload y una fecha de expiración. */
export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ roles: payload.roles })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.code) // "sub" (subject): identificador del usuario
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getSecretKey());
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
