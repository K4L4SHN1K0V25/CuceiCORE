"use client";

/**
 * Entrada de cada página de un portal: la `key` con la ruta monta un
 * contenedor nuevo en cada navegación y dispara `st-rise` (sube 10px y aparece
 * con el resorte). El sidebar y la barra superior no se vuelven a montar.
 */
import { usePathname } from "next/navigation";

export function PortalPageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="st-rise">
      {children}
    </div>
  );
}
