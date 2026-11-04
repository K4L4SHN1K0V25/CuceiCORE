/**
 * Lecturas del correo interno (todos los roles).
 *
 * `server-only`: se ejecuta exclusivamente en el servidor.
 */
import "server-only";

import { apiRequest, orNull } from "@/lib/api/client";
import type { MailDetail, MailItem, MailPerson } from "@/types/mail";

/**
 * Correos recibidos o enviados de quien tiene la sesión.
 *
 * @backend mail.list
 */
export function getMailFolder(folder: "inbox" | "sent"): Promise<MailItem[]> {
  return apiRequest<MailItem[]>("mail.list", { query: { folder } });
}

/**
 * Correo completo; `null` si no existe o no es de la persona.
 *
 * @backend mail.detail
 */
export function getMail(mailId: string): Promise<MailDetail | null> {
  return orNull(apiRequest<MailDetail>("mail.detail", { params: { mailId } }));
}

/**
 * Personas a las que se puede escribir.
 *
 * @backend mail.people
 */
export function getMailPeople(): Promise<MailPerson[]> {
  return apiRequest<MailPerson[]>("mail.people");
}
