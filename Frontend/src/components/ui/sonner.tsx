"use client"

/**
 * Contenedor de notificaciones emergentes (toasts) basado en `sonner`,
 * adaptado al tema claro/oscuro y a la paleta de la aplicación.
 *
 * Convenciones de todos los componentes de `components/ui` (generados con
 * shadcn/ui sobre Base UI):
 *  - `data-slot` identifica cada pieza para poder estilizarla desde el padre
 *    con selectores como `*:data-[slot=avatar]:...`.
 *  - `cn()` combina las clases base con las que llegan por `className`,
 *    resolviendo conflictos de Tailwind a favor de las del consumidor.
 *  - `...props` reenvía cualquier otra prop al elemento subyacente.
 */

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

/**
 * Monta el contenedor de toasts. Lee el tema activo de `next-themes`,
 * sustituye los íconos por los de Lucide y mapea los colores de sonner a las
 * variables CSS de la aplicación (`--popover`, `--border`, etc.).
 */
const Toaster = ({ ...props }: ToasterProps) => {
  // Tema actual de next-themes ("light", "dark" o "system") para que los toasts coincidan.
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
