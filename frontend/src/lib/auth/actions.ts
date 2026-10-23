"use server";

/**
 * Server Actions de autenticación: iniciar y cerrar sesión.
 *
 * `"use server"` convierte cada función exportada en un endpoint que el
 * navegador invoca mediante una petición POST generada por Next.js. El código
 * se ejecuta solo en el servidor: pide el token a la API y lo guarda en la
 * cookie `httpOnly`, así el navegador nunca habla directamente con la API.
 */
import { redirect } from "next/navigation";
import * as z from "zod";

import { ApiError, apiRequest } from "@/lib/api/client";
import { createSession, deleteSession } from "@/lib/auth/session";
import { resolvePostLoginPath, ROUTES } from "@/lib/routes";
import type { User } from "@/types/user";

/** Reglas de validación del formulario de acceso. */
const LoginSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{9}$/, "El código debe tener exactamente 9 dígitos numéricos."),
  password: z.string().min(1, "Ingresa tu contraseña."),
  // Ruta a la que regresar tras iniciar sesión; se valida después con los roles.
  next: z.string().optional(),
});

/**
 * Estado que la acción devuelve al formulario (lo consume `useActionState`).
 * Solo se devuelve cuando el acceso falla; si tiene éxito, la acción redirige.
 */
export interface LoginState {
  /** Error general (credenciales incorrectas). */
  error?: string;
  /** Errores por campo, resultado de la validación con Zod. */
  fieldErrors?: { code?: string[]; password?: string[] };
  /** Código capturado, para no obligar al usuario a reescribirlo tras un error. */
  code?: string;
}

/** Respuesta de `POST /auth/login`. */
interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  user: User;
}

/**
 * Valida las credenciales con la API, crea la sesión y redirige al dashboard.
 *
 * @param _prevState estado anterior (requerido por la firma de `useActionState`).
 * @param formData   campos del formulario: `code`, `password` y `next` (oculto).
 *
 * @backend auth.login
 */
export async function login(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  // 1. Validar el formato de los campos (respuesta inmediata sin ir a la API).
  const parsed = LoginSchema.safeParse({
    code: formData.get("code"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) {
    return {
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      code: String(formData.get("code") ?? ""),
    };
  }
  const { code, password, next } = parsed.data;

  // 2. La API valida la contraseña, registra el intento y emite el token.
  let session: LoginResponse;
  try {
    session = await apiRequest<LoginResponse>("auth.login", { body: { code, password } });
  } catch (error) {
    // 401: mensaje genérico (no revela si el código existe); 429: demasiados intentos.
    if (error instanceof ApiError) return { error: error.message, fieldErrors: error.fieldErrors, code };
    return { error: "No fue posible comunicarse con el servidor. Intenta de nuevo.", code };
  }

  // 3. Guardar el token en la cookie y redirigir.
  await createSession(session.accessToken, session.expiresIn);
  // `redirect()` lanza una excepción especial que Next.js convierte en una
  // navegación; por eso se llama fuera de cualquier try/catch.
  redirect(resolvePostLoginPath(next, session.user.roles));
}

/**
 * Revoca el token en la API, elimina la cookie y envía al usuario al login.
 *
 * @backend auth.logout
 */
export async function logout(): Promise<void> {
  // Si la API no responde, igual se cierra la sesión en este navegador.
  await apiRequest("auth.logout").catch(() => null);
  await deleteSession();
  redirect(ROUTES.login);
}
