/**
 * Página 404 global.
 *
 * Next.js la muestra cuando ninguna ruta coincide con la URL (o cuando se
 * invoca `notFound()`, p. ej. una clase en la que el alumno no está inscrito).
 * "Ir a mi portal" lleva a "/", que el proxy redirige al portal de la sesión
 * o al acceso si no la hay.
 */
import Link from "next/link";

import { PRIMARY_PILL, StatusScreen } from "@/components/public/status-screen";

export default function NotFound() {
  return (
    <StatusScreen
      code="ERROR 404"
      title="Esta página no existe"
      description="La dirección no es correcta o el contenido ya no está disponible para tu cuenta."
      actions={
        <Link href="/" className={PRIMARY_PILL}>
          Ir a mi portal
        </Link>
      }
    />
  );
}
