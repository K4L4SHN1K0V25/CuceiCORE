/**
 * Detalle de una solicitud ("/alumno/tramites/[id]", donde id es el folio).
 *
 * Muestra la respuesta de Control Escolar, los datos capturados (con la
 * referencia de pago de los documentos), el historial de estados como línea
 * de tiempo y las acciones disponibles:
 *  - "Comprobante" en PDF, siempre.
 *  - "Cancelar solicitud" mientras esté en estado "enviada".
 *  - "Ver documento" cuando una constancia o kardex fue aprobado (las copias
 *    certificadas se entregan impresas en ventanilla).
 * Si el folio no existe o pertenece a otro alumno, responde con 404.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileDown, Receipt } from "lucide-react";

import { RequestDetailsList, RequestResponse, RequestTimeline } from "@/components/shared/request-info";
import { RequestStatusBadge } from "@/components/shared/status-badges";
import { CancelRequestButton } from "@/components/student/cancel-request-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { hasPrintableDocument, REQUEST_TYPES } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getStudentRequest } from "@/services/student";

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Título dinámico con el folio. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Solicitud ${id}` };
}

/** Datos, historial y acciones de la solicitud. */
export default async function StudentRequestDetailPage({ params }: PageProps) {
  const { id } = await params;
  await requireRole("alumno");
  const request = await getStudentRequest(id);
  if (!request) notFound();

  const info = REQUEST_TYPES[request.details.type];
  // Solo las constancias y el kardex generan un documento que se puede ver.
  const hasDocument = request.status === "aprobada" && hasPrintableDocument(request.details.type);

  return (
    <>
      <Link href="/alumno/tramites" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Trámites
      </Link>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-sm text-muted-foreground">{request.id}</p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{info.title}</h1>
          <div className="mt-2">
            <RequestStatusBadge status={request.status} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/tramites/${request.id}/comprobante`} className={buttonVariants({ variant: "outline" })}>
            <Receipt /> Comprobante
          </a>
          {hasDocument && (
            <Link href={`/alumno/tramites/${request.id}/documento`} className={buttonVariants()}>
              <FileDown /> Ver documento
            </Link>
          )}
          {request.status === "enviada" && <CancelRequestButton requestId={request.id} />}
        </div>
      </div>

      <div className="mb-6 empty:hidden">
        <RequestResponse request={request} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* --- Datos de la solicitud --- */}
        <Card>
          <CardHeader>
            <CardTitle>Datos de la solicitud</CardTitle>
          </CardHeader>
          <CardContent>
            <RequestDetailsList request={request} />
          </CardContent>
        </Card>

        {/* --- Historial (línea de tiempo) --- */}
        <Card>
          <CardHeader>
            <CardTitle>Seguimiento</CardTitle>
          </CardHeader>
          <CardContent>
            <RequestTimeline request={request} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
