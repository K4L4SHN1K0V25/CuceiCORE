/**
 * Esqueleto de carga genérico de un dashboard: título, fila de indicadores y
 * un bloque de contenido. Lo usan los archivos `loading.tsx` de los portales.
 */
import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder con la forma aproximada de una página de dashboard. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Cargando">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
