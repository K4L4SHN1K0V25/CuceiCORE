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

import { RequestStatusBadge } from "@/components/shared/status-badges";
import { CancelRequestButton } from "@/components/student/cancel-request-button";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CONSTANCIA_KINDS, REQUEST_STATUS, REQUEST_TYPES } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCourse, getStudentRequest } from "@/services/student";
import type { RequestDetails } from "@/types/requests";

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Título dinámico con el folio. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Solicitud ${id}` };
}

/** Convierte los detalles de la solicitud en pares etiqueta/valor para mostrarlos. */
function detailRows(details: RequestDetails): [string, string][] {
  switch (details.type) {
    case "constancia":
      return [
        ["Tipo", CONSTANCIA_KINDS[details.kind]],
        ["Propósito", details.purpose],
        ["Copias", String(details.copies)],
        ["Formato", details.format === "digital" ? "Digital (PDF)" : "Impreso"],
      ];
    case "kardex-certificado":
      return [
        ["Propósito", details.purpose],
        ["Copias", String(details.copies)],
        ["Formato", details.format === "digital" ? "Digital (PDF)" : "Impreso"],
      ];
    case "alta-materia":
    case "baja-materia":
      return [
        ["Materia", `${details.courseKey} · ${getCourse(details.courseKey).name}`],
        ["NRC", details.groupId],
        ["Motivo", details.reason],
      ];
  }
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
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
              {detailRows(request.details).map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
              <dt className="text-muted-foreground">Costo</dt>
              <dd>{info.cost > 0 ? formatCurrency(info.cost) : "Sin costo"}</dd>
              <dt className="text-muted-foreground">Fecha de solicitud</dt>
              <dd>{formatDateTime(request.createdAt)}</dd>
            </dl>
          </CardContent>
        </Card>

        {/* --- Historial (línea de tiempo) --- */}
        <Card>
          <CardHeader>
            <CardTitle>Seguimiento</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="relative flex flex-col gap-5 border-l pl-6">
              {request.history.map((event, i) => (
                <li key={i} className="relative">
                  {/* Punto sobre la línea vertical; el último evento se resalta */}
                  <span
                    className={cn(
                      "absolute top-1 -left-[1.9rem] size-3 rounded-full border-2 border-background",
                      i === request.history.length - 1 ? "bg-primary" : "bg-muted-foreground/40",
                    )}
                    aria-hidden
                  />
                  <p className="text-sm font-medium">{REQUEST_STATUS[event.status].label}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(event.at)} · {event.by}
                  </p>
                  {event.note && <p className="mt-1 rounded-md bg-muted/60 p-2 text-sm">{event.note}</p>}
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
