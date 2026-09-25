"use client";

/**
 * Botón que abre el diálogo de impresión del navegador (`window.print()`),
 * desde el cual también se puede "Guardar como PDF". Se oculta al imprimir.
 */
import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Botón de impresión; `print:hidden` evita que aparezca en el documento impreso. */
export function PrintButton() {
  return (
    <Button onClick={() => window.print()} className="print:hidden">
      <Printer /> Imprimir / Guardar PDF
    </Button>
  );
}
