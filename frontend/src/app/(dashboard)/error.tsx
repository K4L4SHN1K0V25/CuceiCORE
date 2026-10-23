"use client";

/**
 * Límite de error de los tres portales (alumno, profesor, administrativo).
 *
 * Next.js lo muestra cuando una página, layout o acción de un portal lanza una
 * excepción no controlada. Vive en `(dashboard)` (por encima de los layouts de
 * cada rol) para cubrir también los errores del propio layout; por eso ocupa
 * la pantalla completa. Antes, el usuario veía el error genérico de Next.js.
 */
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

interface DashboardErrorProps {
  error: Error & { digest?: string };
  /** Vuelve a renderizar el segmento que falló. */
  reset: () => void;
}

/** Mensaje amable con opción de reintentar; el detalle técnico va a la consola. */
export default function DashboardError({ error, reset }: DashboardErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <EmptyState
        icon={TriangleAlert}
        title="Algo salió mal al cargar esta sección"
        description={
          error.digest
            ? `Intenta de nuevo. Si el problema persiste, reporta el código ${error.digest}.`
            : "Intenta de nuevo. Si el problema persiste, contacta a soporte."
        }
        action={<Button onClick={reset}>Reintentar</Button>}
        className="w-full max-w-md"
      />
    </div>
  );
}
