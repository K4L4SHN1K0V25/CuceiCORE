"use client"

/**
 * Línea divisoria horizontal o vertical (Base UI Separator), accesible
 * para lectores de pantalla mediante `role="separator"`.
 *
 * Convenciones de todos los componentes de `components/ui` (generados con
 * shadcn/ui sobre Base UI):
 *  - `data-slot` identifica cada pieza para poder estilizarla desde el padre
 *    con selectores como `*:data-[slot=avatar]:...`.
 *  - `cn()` combina las clases base con las que llegan por `className`,
 *    resolviendo conflictos de Tailwind a favor de las del consumidor.
 *  - `...props` reenvía cualquier otra prop al elemento subyacente.
 */

import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"
import { cn } from "cn"

/**
 * Divisor. `orientation` decide si es una línea horizontal (1px de alto)
 * o vertical (1px de ancho).
 */
function Separator({
  className,
  orientation = "horizontal",
  ...props
}: SeparatorPrimitive.Props) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn(
        "shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch",
        className
      )}
      {...props}
    />
  )
}

export { Separator }
