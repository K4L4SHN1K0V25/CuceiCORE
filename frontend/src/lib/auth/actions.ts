"use server";

/**
 * Server Actions de autenticación: iniciar y cerrar sesión.
 *
 * `"use server"` convierte cada función exportada en un endpoint que el
 * navegador invoca mediante una petición POST generada por Next.js. El código
 * se ejecuta solo en el servidor, por lo que puede leer las credenciales mock
 * y escribir la cookie `httpOnly`.
 */
import { redirect } from "next/navigation";
import * as z from "zod";

import { createSession, deleteSession } from "@/lib/auth/session";
import { resolvePostLoginPath, ROUTES } from "@/lib/routes";
import { findUserByCredentials } from "@/mocks/users";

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

/** Tiempo de respuesta simulado (ms) para imitar la latencia de un servidor real. */
const SIMULATED_LATENCY_MS = 600;

/**
 * Valida las credenciales, crea la sesión y redirige al dashboard.
 *
 * @param _prevState estado anterior (requerido por la firma de `useActionState`).
 * @param formData   campos del formulario: `code`, `password` y `next` (oculto).
 *
 * @backend auth.login
 */
export async function login(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  // 1. Validar el formato de los campos.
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

  // 2. Simular la latencia de red y comprobar las credenciales contra el mock.
  await new Promise((resolve) => setTimeout(resolve, SIMULATED_LATENCY_MS));
  const user = findUserByCredentials(code, password);
  if (!user) {
    // Mensaje genérico: no revela si el código existe o si falló la contraseña.
    return { error: "Código o contraseña incorrectos.", code };
  }

  // 3. Crear la sesión (cookie firmada) y redirigir.
  await createSession({ code: user.code, roles: user.roles });
  // `redirect()` lanza una excepción especial que Next.js convierte en una
  // navegación; por eso se llama fuera de cualquier try/catch.
  redirect(resolvePostLoginPath(next, user.roles));
}

/**
 * Elimina la sesión y envía al usuario a la pantalla de acceso.
 *
 * @backend auth.logout
 */
export async function logout(): Promise<void> {
  await deleteSession();
  redirect(ROUTES.login);
}
