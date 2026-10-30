/**
 * Esqueleto de carga de los portales con diseño estilo Apple: título grande,
 * una fila de indicadores y una tarjeta de lista con filas (la forma real del
 * contenido, no un indicador genérico). Lo usan los `loading.tsx`.
 */
import { Skeleton } from "@/components/ui/skeleton";

export function PortalSkeleton() {
  return (
    <div aria-busy="true" aria-label="Cargando" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3.5 w-40 rounded-full" />
        <Skeleton className="h-9 w-64 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="st-surface flex flex-col gap-3 p-[18px]">
            <Skeleton className="h-3 w-24 rounded-full" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        ))}
      </div>
      <div className="st-surface flex flex-col">
        <Skeleton className="m-5 h-5 w-36 rounded-full" />
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center gap-3.5 border-t border-border px-5 py-3">
            <Skeleton className="size-9 rounded-[10px]" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-1/2 rounded-full" />
              <Skeleton className="h-3 w-1/3 rounded-full" />
            </div>
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
