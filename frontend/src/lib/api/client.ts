/**
 * Cliente HTTP del servidor de Next.js hacia la API del backend (FastAPI).
 *
 * Estado actual: la aplicación funciona con la base simulada
 * (`mocks/db`) y ninguna página ni acción llama a este cliente. Está listo
 * para usarse al conectar el backend: se configura `BACKEND_API_URL` y, en
 * cada función marcada con `@backend <id>`, el acceso a `getDb()` se sustituye
 * por `apiRequest(<id>, …)` (ejemplos en `docs/PropuestaBACKEND.md`).
 *
 * Qué resuelve:
 *  - URL base desde `BACKEND_API_URL` y ruta desde el catálogo `API_ENDPOINTS`.
 *  - Token del usuario: reenvía el de la cookie de sesión como `Bearer`.
 *  - Cuerpo JSON o `FormData` (entregas y material con archivos).
 *  - Errores: convierte las respuestas 4xx/5xx en `ApiError`, que se traduce
 *    al `ActionState` de los formularios con `toActionState`.
 *
 * `server-only`: el token nunca llega al navegador.
 */
import "server-only";

import { cookies } from "next/headers";

import type { ActionState } from "@/lib/actions/student";
import { SESSION_COOKIE } from "@/lib/auth/session-token";
import { API_ENDPOINTS, buildPath, type EndpointId } from "@/lib/api/endpoints";

/** Tiempo máximo de espera de una petición al backend. */
const REQUEST_TIMEOUT_MS = 10_000;

/** URL base del backend, o `null` si no está configurada (modo simulado). */
export function backendBaseUrl(): string | null {
  return process.env.BACKEND_API_URL?.replace(/\/$/, "") || null;
}

/**
 * Error de la API. El backend responde los errores con el formato
 * `{ detail: string, fieldErrors?: Record<string, string[]> }`.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Opciones de una petición. */
export interface ApiRequestOptions {
  /** Valores de los parámetros de la ruta (`{requestId}` → `{ requestId: "…" }`). */
  params?: Record<string, string>;
  /** Parámetros de consulta; se omiten los `undefined`. */
  query?: Record<string, string | number | undefined>;
  /** Cuerpo JSON. */
  body?: unknown;
  /** Cuerpo multipart (archivos). Tiene prioridad sobre `body`. */
  formData?: FormData;
}

/**
 * Llama a un endpoint del catálogo y devuelve la respuesta ya interpretada:
 * JSON como `T`, `null` en respuestas 204, o el `Response` crudo si
 * `raw` es verdadero (descargas de archivos y CSV).
 */
export async function apiRequest(id: EndpointId, options: ApiRequestOptions & { raw: true }): Promise<Response>;
export async function apiRequest<T>(id: EndpointId, options?: ApiRequestOptions): Promise<T>;
export async function apiRequest<T>(id: EndpointId, options: ApiRequestOptions & { raw?: boolean } = {}): Promise<T | Response> {
  const base = backendBaseUrl();
  if (!base) throw new ApiError(503, "El backend no está configurado (falta BACKEND_API_URL).");

  const url = new URL(base + buildPath(id, options.params));
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  const headers = new Headers({ Accept: "application/json" });
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let body: BodyInit | undefined;
  if (options.formData) {
    // Con FormData, `fetch` genera el Content-Type multipart con su boundary.
    body = options.formData;
  } else if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(options.body);
  }

  const response = await fetch(url, {
    method: API_ENDPOINTS[id].method,
    headers,
    body,
    // Los datos son por usuario y cambian constantemente: no se guardan en la caché de Next.
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as { detail?: string; fieldErrors?: Record<string, string[]> };
    throw new ApiError(response.status, error.detail ?? `Error ${response.status} en ${id}`, error.fieldErrors);
  }
  if (options.raw) return response;
  if (response.status === 204) return null as T;
  return (await response.json()) as T;
}

/**
 * Traduce un error del backend al estado que esperan los formularios
 * (`ActionState`), para mostrar el mensaje general y los errores por campo
 * igual que con la validación local.
 */
export function toActionState(error: unknown): ActionState {
  if (error instanceof ApiError) {
    return { error: error.message, fieldErrors: error.fieldErrors };
  }
  return { error: "No fue posible comunicarse con el servidor. Intenta de nuevo." };
}
