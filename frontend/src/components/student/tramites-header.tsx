"use client";

/**
 * Encabezado común de la sección Trámites: título grande "Trámites" y las
 * píldoras de navegación. No se muestra en el detalle de una solicitud
 * (`/alumno/tramites/TR-…`), que tiene su propio encabezado.
 */
import { usePathname } from "next/navigation";

import { TramitesNav } from "@/components/student/tramites-nav";
import { LargeTitle } from "@/components/portal/ui/primitives";

export function TramitesHeader({ openCount }: { openCount: number }) {
  const pathname = usePathname();
  if (/^\/alumno\/tramites\/TR-/.test(pathname)) return null;

  return (
    <>
      <LargeTitle eyebrow="Documentos, aclaraciones y movimientos escolares sin ir a ventanilla" title="Trámites" className="mb-4" />
      <TramitesNav openCount={openCount} />
    </>
  );
}
