"use client";

/**
 * Límite de error de los tres portales (alumno, profesor, administrativo).
 *
 * Next.js lo muestra cuando una página, layout o acción de un portal lanza una
 * excepción no controlada. Vive en `(dashboard)` (por encima de los layouts de
 * cada rol) para cubrir también los errores del propio layout; por eso ocupa
 * la pantalla completa, con el mismo escenario que el 404. El detalle técnico
 * va a la consola y el identificador se muestra para reportarlo.
 */
import { useEffect } from "react";
import { RotateCw } from "lucide-react";
import Link from "next/link";

import { PRIMARY_PILL, SECONDARY_PILL, StatusScreen } from "@/components/public/status-screen";

interface DashboardErrorProps {
  error: Error & { digest?: string };
  /** Vuelve a renderizar el segmento que falló. */
  reset: () => void;
}

export default function DashboardError({ error, reset }: DashboardErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusScreen
      code="ALGO SALIÓ MAL"
      title="No pudimos cargar esta sección"
      description="Puede ser un problema momentáneo de conexión. Intenta de nuevo; si sigue pasando, avisa a soporte."
      detail={error.digest ? `Código para soporte: ${error.digest}` : undefined}
      actions={
        <>
          <button type="button" onClick={reset} className={PRIMARY_PILL}>
            <RotateCw className="size-4" aria-hidden /> Reintentar
          </button>
          <Link href="/" className={SECONDARY_PILL}>
            Ir a mi portal
          </Link>
        </>
      }
    />
  );
}
