/**
 * Avisos de la campana (todos los roles): grupo asignado, propuesta de
 * horario resuelta, turno de registro e invitación al aula.
 *
 * `server-only`: se ejecuta exclusivamente en el servidor.
 */
import "server-only";

import { cache } from "react";

import { apiRequest } from "@/lib/api/client";
import type { NotificationsView } from "@/types/offer";

/**
 * Avisos recientes de quien tiene la sesión. Si la API no responde, la
 * campana queda vacía en lugar de romper la página.
 *
 * @backend auth.notifications
 */
export const getNotifications = cache(async (): Promise<NotificationsView> => {
  try {
    return await apiRequest<NotificationsView>("auth.notifications");
  } catch {
    return { unread: 0, mailUnread: 0, items: [] };
  }
});
