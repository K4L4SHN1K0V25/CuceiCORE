/**
 * Estado de carga del portal administrativo.
 *
 * Next.js lo muestra automáticamente (mediante React Suspense) mientras se
 * renderiza en el servidor cualquier página bajo "/admin"; el sidebar y el
 * encabezado permanecen visibles.
 */
import { PageSkeleton } from "@/components/shared/page-skeleton";

/** Esqueleto genérico: título, fila de indicadores y bloque de contenido. */
export default function AdminLoading() {
  return <PageSkeleton />;
}
