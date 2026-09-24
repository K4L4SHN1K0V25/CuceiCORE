"use client"

/**
 * Etiqueta de formulario asociada a un campo mediante `htmlFor`.
 *
 * Convenciones de todos los componentes de `components/ui` (generados con
 * shadcn/ui sobre Base UI):
 *  - `data-slot` identifica cada pieza para poder estilizarla desde el padre
 *    con selectores como `*:data-[slot=avatar]:...`.
 *  - `cn()` combina las clases base con las que llegan por `className`,
 *    resolviendo conflictos de Tailwind a favor de las del consumidor.
 *  - `...props` reenvía cualquier otra prop al elemento subyacente.
 */

import * as React from "react"
import { cn } from "cn"

/**
 * Etiqueta. Se atenúa automáticamente si el campo asociado (hermano `peer`)
 * o el grupo que la contiene están deshabilitados.
 */
function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Label }
