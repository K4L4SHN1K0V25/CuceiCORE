/**
 * Llama a una Server Action desde un botón sin arriesgar toda la pantalla.
 *
 * Si la petición se interrumpe (red, servidor reiniciando, navegación a medias)
 * la promesa se rechaza; dentro de `startTransition` ese rechazo llega a
 * `error.tsx` y el usuario pierde la página por un fallo que basta con reintentar.
 * Aquí se convierte en un `ActionState` con error, que cada botón muestra en su aviso.
 */
import type { ActionState } from "@/lib/actions/student";

export async function safeAction(action: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await action();
  } catch {
    return { error: "No se pudo completar la acción por un problema de conexión. Revisa si se aplicó e inténtalo de nuevo." };
  }
}
