"use server";

/**
 * Server Action de los avisos de la campana (todos los roles).
 */
import { revalidatePath } from "next/cache";

import type { ActionState } from "@/lib/actions/student";
import { apiRequest, toActionState } from "@/lib/api/client";
import { getCurrentUser } from "@/lib/auth/dal";

/**
 * Marca como leídos todos los avisos de quien tiene la sesión (al abrir la campana).
 *
 * @backend auth.readNotifications
 */
export async function markNotificationsRead(): Promise<ActionState> {
  if (!(await getCurrentUser())) return { error: "Tu sesión expiró." };
  try {
    await apiRequest("auth.readNotifications");
  } catch (error) {
    return toActionState(error);
  }
  // La campana vive en el layout de cada portal.
  revalidatePath("/", "layout");
  return { ok: true };
}
