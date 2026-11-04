"use client";

/**
 * Marca un correo como leído al abrirlo. Va en un efecto, no en la lectura de
 * la página, para que una precarga del enlace no lo dé por leído y para que
 * el contador del menú se actualice (la acción revalida el layout).
 */
import { useEffect } from "react";

import { markMailRead } from "@/lib/actions/mail";

export function MailMarkRead({ mailId }: { mailId: string }) {
  useEffect(() => {
    void markMailRead(mailId);
  }, [mailId]);
  return null;
}
