"use client";

/**
 * Transición de entrada del contenido al navegar entre páginas.
 *
 * La `key` con la ruta hace que React monte un <div> nuevo en cada
 * navegación, lo que dispara la animación de tw-animate-css (aparecer +
 * subir 8px). Vive dentro de AppShell, así que el sidebar y el encabezado no
 * se vuelven a montar. Con prefers-reduced-motion el bloque global de
 * globals.css reduce la animación a casi 0 ms.
 */
import { usePathname } from "next/navigation";

export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="animate-in duration-300 ease-out fade-in slide-in-from-bottom-2">
      {children}
    </div>
  );
}
