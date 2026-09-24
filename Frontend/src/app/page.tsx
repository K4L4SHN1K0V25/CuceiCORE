/**
 * Ruta raíz "/".
 *
 * La plataforma no tiene página pública de inicio: todo usuario entra por el
 * login. `redirect()` se ejecuta en el servidor y responde con un código HTTP
 * 307 hacia "/login", por lo que esta página nunca llega a renderizar HTML.
 */
import { redirect } from "next/navigation";

import { ROUTES } from "@/lib/routes";

/**
 * No renderiza nada: `redirect()` interrumpe el renderizado y envía al login.
 */
export default function HomePage() {
  redirect(ROUTES.login);
}
