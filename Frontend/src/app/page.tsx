/**
 * Ruta raíz "/".
 *
 * La plataforma no tiene página pública de inicio. Normalmente el proxy
 * (`src/proxy.ts`) intercepta "/" antes de llegar aquí y redirige al login o
 * al dashboard según haya sesión. Esta página es el respaldo del servidor: si
 * se alcanzara, `redirect()` responde con un 307 hacia "/login".
 */
import { redirect } from "next/navigation";

import { ROUTES } from "@/lib/routes";

/**
 * No renderiza nada: `redirect()` interrumpe el renderizado y envía al login.
 */
export default function HomePage() {
  redirect(ROUTES.login);
}
