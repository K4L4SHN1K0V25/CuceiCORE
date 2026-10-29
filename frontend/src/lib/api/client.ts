/**
 * Cliente HTTP del servidor de Next.js hacia la API del backend (FastAPI).
 *
 * Todos los datos de la aplicación pasan por aquí: cada servicio, Server
 * Action y Route Handler marcado con `@backend <id>` llama a
 * `apiRequest(<id>, …)`. La URL de la API sale de `BACKEND_API_URL`
 * (en Docker, http://backend:8000).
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

/**
 * URL base del backend. Orden: `BACKEND_API_URL`; en Vercel, el mismo
 * dominio (la API es el servicio `api` de `vercel.json` montado en /api/v1);
 * si no, la API local de `uvicorn` (desarrollo).
 */
export function backendBaseUrl(): string {
  if (process.env.BACKEND_API_URL) return process.env.BACKEND_API_URL.replace(/\/$/, "");
  // Producción usa el dominio público (las URL de cada despliegue pueden estar protegidas).
  const vercelHost =
    process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
  return vercelHost ? `https://${vercelHost}` : "http://localhost:8000";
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
 * Devuelve `null` si la API responde 404 (no existe o no le pertenece al
 * usuario); cualquier otro error se propaga. Las páginas lo convierten en `notFound()`.
 */
export async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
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
