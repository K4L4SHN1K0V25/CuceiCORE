/**
 * Página 404 global.
 *
 * Next.js la muestra automáticamente cuando ninguna ruta del App Router
 * coincide con la URL solicitada (o cuando se invoca `notFound()`). Incluye
 * un botón que devuelve al usuario a la pantalla de acceso.
 */
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { ROUTES } from "@/lib/routes";

/**
 * Mensaje centrado de "Página no encontrada" con el código de error y un enlace a "/login".
 */
export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      {/* Código de error como dato, en mono (sin ícono en burbuja) */}
      <p className="font-mono text-sm text-muted-foreground">Error 404</p>
      <h1 className="font-heading text-2xl font-semibold">Página no encontrada</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        La ruta no existe o corresponde a un módulo que se desarrollará en una fase posterior del
        proyecto.
      </p>
      <Link href={ROUTES.login} className={buttonVariants()}>
        Volver al inicio
      </Link>
    </div>
  );
}
