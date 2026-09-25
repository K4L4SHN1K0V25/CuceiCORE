/**
 * Estado de carga del portal del alumno.
 *
 * Next.js muestra este componente automáticamente (mediante React Suspense)
 * mientras se renderiza en el servidor cualquier página bajo "/alumno". El
 * sidebar y el encabezado permanecen visibles; solo el contenido se sustituye
 * por esqueletos con la forma aproximada de la página.
 */
import { Skeleton } from "@/components/ui/skeleton";

/** Esqueleto genérico: título, fila de indicadores y bloque de contenido. */
export default function StudentLoading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Cargando">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
