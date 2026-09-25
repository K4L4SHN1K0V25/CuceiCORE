/**
 * Detalle de una solicitud ("/alumno/tramites/[id]", donde id es el folio).
 *
 * Muestra los datos capturados, el historial de estados como línea de tiempo
 * y las acciones disponibles:
 *  - "Cancelar solicitud" mientras esté en estado "enviada".
 *  - "Ver documento" cuando una constancia o kardex fue aprobado.
 * Si el folio no existe o pertenece a otro alumno, responde con 404.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileDown } from "lucide-react";

import { RequestDetailsList, RequestTimeline } from "@/components/shared/request-info";
import { RequestStatusBadge } from "@/components/shared/status-badges";
import { CancelRequestButton } from "@/components/student/cancel-request-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { REQUEST_TYPES } from "@/config/request-types";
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
  const user = await requireRole("alumno");
  const request = getStudentRequest(user.code, id);
  if (!request) notFound();

  const info = REQUEST_TYPES[request.details.type];
  // Solo los documentos (constancia y kardex) generan un archivo descargable.
  const hasDocument =
    request.status === "aprobada" && (request.details.type === "constancia" || request.details.type === "kardex-certificado");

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
        <div className="flex gap-2">
          {hasDocument && (
            <Link href={`/alumno/tramites/${request.id}/documento`} className={buttonVariants()}>
              <FileDown /> Ver documento
            </Link>
          )}
          {request.status === "enviada" && <CancelRequestButton requestId={request.id} />}
        </div>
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
