/**
 * Esqueleto de carga: bloque gris animado que ocupa el lugar del contenido
 * mientras se obtiene (ver los archivos `loading.tsx`).
 *
 * Convenciones de todos los componentes de `components/ui` (generados con
 * shadcn/ui sobre Base UI):
 *  - `data-slot` identifica cada pieza para poder estilizarla desde el padre.
 *  - `cn()` combina las clases base con las que llegan por `className`.
 *  - `...props` reenvía cualquier otra prop al elemento subyacente.
 */
import { cn } from "cn"

/**
 * Bloque animado; se le da tamaño con `className`.
 */
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  )
}

export { Skeleton }
