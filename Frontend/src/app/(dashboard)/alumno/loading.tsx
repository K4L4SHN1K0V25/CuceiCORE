/**
 * Estado de carga del portal del alumno.
 *
 * Next.js muestra este componente automáticamente (mediante React Suspense)
 * mientras se renderiza en el servidor cualquier página bajo "/alumno". El
 * sidebar y el encabezado permanecen visibles; solo el contenido se sustituye
 * por esqueletos con la forma aproximada de la página.
 */
import { PageSkeleton } from "@/components/shared/page-skeleton";

/** Esqueleto genérico: título, fila de indicadores y bloque de contenido. */
export default function StudentLoading() {
  return <PageSkeleton />;
}
