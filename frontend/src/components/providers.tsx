"use client";

/**
 * Proveedores globales de contexto (lado cliente).
 *
 * Se agrupan aquí para mantener el `layout.tsx` raíz como Server Component:
 *  - ThemeProvider: tema claro, oscuro o daltonismo, persistido en localStorage.
 *  - TooltipProvider: requerido por los tooltips de shadcn/Base UI.
 *  - Toaster: contenedor único de notificaciones emergentes (sonner); cualquier
 *    componente puede mostrar una llamando a `toast("mensaje")`.
 *
 * Opciones de ThemeProvider:
 *  - attribute="class": aplica el tema como clase (`.dark`) en <html>.
 *  - themes: los tres temas; cada uno es una clase de `globals.css`.
 *  - defaultTheme="light" + enableSystem: inicia en claro, pero permite
 *    seguir la preferencia del sistema operativo (claro u oscuro).
 *  - disableTransitionOnChange: evita animaciones de color al cambiar de tema.
 */
import { ThemeProvider } from "next-themes";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

/** Envuelve el árbol de la aplicación con todos los proveedores globales. */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      themes={["light", "dark", "daltonismo"]}
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      <TooltipProvider>
        {children}
        <Toaster richColors position="top-right" />
      </TooltipProvider>
    </ThemeProvider>
  );
}
