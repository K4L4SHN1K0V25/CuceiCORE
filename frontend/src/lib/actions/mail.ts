"use server";

/**
 * Server Actions del correo interno (todos los roles). La API valida
 * destinatarios, asunto, mensaje y adjuntos.
 */
import { revalidatePath } from "next/cache";

import type { ActionState } from "@/lib/actions/student";
import { apiRequest, toActionState } from "@/lib/api/client";
import { getCurrentUser } from "@/lib/auth/dal";

/**
 * Envía un correo de 1 a N personas (`to` repetido) con adjuntos opcionales.
 *
 * @backend mail.send
 */
export async function sendMail(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await getCurrentUser())) return { error: "Tu sesión expiró." };
  const body = new FormData();
  for (const code of formData.getAll("to")) body.append("to", String(code));
  body.set("subject", String(formData.get("subject") ?? ""));
  body.set("body", String(formData.get("body") ?? ""));
  // El navegador manda un archivo vacío sin nombre si no se eligió ninguno.
  for (const file of formData.getAll("files")) {
    if (file instanceof File && file.size > 0) body.append("files", file, file.name);
  }
  try {
    await apiRequest("mail.send", { formData: body });
  } catch (error) {
    return toActionState(error);
  }
  // El contador de correos vive en el layout de cada portal.
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * Marca como leído un correo recibido (al abrirlo).
 *
 * @backend mail.read
 */
export async function markMailRead(mailId: string): Promise<ActionState> {
  if (!(await getCurrentUser())) return { error: "Tu sesión expiró." };
  try {
    await apiRequest("mail.read", { params: { mailId } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
