/**
 * "Solicitud de documentos y copias certificadas" ("/alumno/tramites/documentos").
 *
 * Avisos de SIATCE (costo a la orden de pago, horario de ventanilla) y el
 * carrito `DocumentCart`. `?tipo=` llega desde la paleta de comandos y deja
 * ese documento marcado.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Info } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { DocumentCart } from "@/components/student/document-cart";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DOCUMENT_TYPES } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import type { DocumentType } from "@/types/requests";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Solicitud de documentos" };

interface PageProps {
  searchParams: Promise<{ tipo?: string }>;
}

/** Avisos y carrito de documentos. */
export default async function DocumentsPage({ searchParams }: PageProps) {
  await requireRole("alumno");
  const { tipo } = await searchParams;
  const preselected = DOCUMENT_TYPES.find((t) => t === tipo) as DocumentType | undefined;

  return (
    <>
      <Link href="/alumno/tramites" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Trámites
      </Link>
      <PageHeader
        title="Solicitud de documentos"
        description="Copias certificadas de documentos de tu expediente y documentos generados por tu estancia en el centro."
      />

      <Alert className="mb-6">
        <Info />
        <AlertDescription>
          Cada documento tiene un costo que se carga a tu orden de pago. No necesitas pagarlo antes de recibirlo: basta con el
          comprobante del trámite, impreso o electrónico. Horario de ventanilla: lunes a viernes de 09:00 a 17:00 h.
        </AlertDescription>
      </Alert>

      <Card>
        <CardContent>
          <DocumentCart preselected={preselected} />
        </CardContent>
      </Card>
    </>
  );
}
