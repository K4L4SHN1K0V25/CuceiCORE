/**
 * Detalle de una solicitud ("/alumno/tramites/[id]", donde id es el folio).
 *
 * Diseño estilo Apple:
 *  - Migas, folio como antetítulo, título grande y acciones en píldora
 *    (comprobante, ver documento, cancelar mientras esté "enviada").
 *  - Rastreador de estado tipo pedido: Enviada → En revisión → Resuelta
 *    (aprobada, rechazada o cancelada); la barra se llena al aparecer.
 *  - La respuesta de Control Escolar, los datos capturados y el historial.
 * Si el folio no existe o es de otro alumno, responde con 404.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, ChevronLeft, FileDown, Receipt, X } from "lucide-react";

import { RequestDetailsList, RequestResponse, RequestTimeline } from "@/components/shared/request-info";
import { CancelRequestButton } from "@/components/student/cancel-request-button";
import { SectionCard } from "@/components/portal/ui/primitives";
import { hasPrintableDocument, REQUEST_STATUS } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getRequestCatalog, getStudentRequest } from "@/services/student";

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Título dinámico con el folio. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Solicitud ${id}` };
}

/** Datos, seguimiento y acciones de la solicitud. */
export default async function StudentRequestDetailPage({ params }: PageProps) {
  const { id } = await params;
  await requireRole("alumno");
  const request = await getStudentRequest(id);
  if (!request) notFound();

  const info = (await getRequestCatalog())[request.details.type];
  // Solo las constancias y el kardex generan un documento que se puede ver
  const hasDocument = request.status === "aprobada" && hasPrintableDocument(request.details.type);
  // Paso alcanzado en el rastreador (0 enviada, 1 en revisión, 2 resuelta)
  const step = request.status === "enviada" ? 0 : request.status === "en-revision" ? 1 : 2;
  const failed = request.status === "rechazada" || request.status === "cancelada";
  const steps = ["Enviada", "En revisión", step === 2 ? REQUEST_STATUS[request.status].label : "Resuelta"];

  return (
    <>
      <Link href="/alumno/tramites" className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Mis solicitudes
      </Link>

      <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-[13px] text-muted-foreground">
            {request.id} · {formatDate(request.createdAt)}
          </p>
          <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.024em] sm:text-[34px]">{info.title}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/tramites/${request.id}/comprobante`}
            className="st-press inline-flex h-9 items-center gap-1.5 rounded-full bg-primary/10 px-4 text-[13px] font-semibold text-primary hover:bg-primary/15"
          >
            <Receipt className="size-4" aria-hidden /> Comprobante
          </a>
          {hasDocument && (
            <Link
              href={`/alumno/tramites/${request.id}/documento`}
              className="st-press inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
            >
              <FileDown className="size-4" aria-hidden /> Ver documento
            </Link>
          )}
          {request.status === "enviada" && <CancelRequestButton requestId={request.id} />}
        </div>
      </header>

      {/* --- Rastreador de estado --- */}
      <section className="st-surface st-rise mb-5 p-5" aria-label={`Estado: ${REQUEST_STATUS[request.status].label}`}>
        <ol className="relative grid grid-cols-3">
          {/* Riel y su relleno (crece hasta el paso alcanzado) */}
          <span aria-hidden className="absolute top-[13px] right-[16.66%] left-[16.66%] h-[3px] rounded-full bg-foreground/[0.08]" />
          <span
            aria-hidden
            className={cn("st-grow-x absolute top-[13px] left-[16.66%] h-[3px] rounded-full", failed ? "bg-destructive" : "bg-primary")}
            style={{ width: `${(step / 2) * 66.66}%` }}
          />
          {steps.map((label, i) => {
            const reached = i <= step;
            const isFail = failed && i === 2;
            return (
              <li key={label} className="relative flex flex-col items-center gap-2 text-center">
                <span
                  className={cn(
                    "flex size-7 items-center justify-center rounded-full ring-4 ring-card",
                    reached ? (isFail ? "bg-destructive text-white" : "bg-primary text-primary-foreground") : "bg-foreground/[0.08] text-muted-foreground",
                  )}
                >
                  {isFail ? <X className="size-4" aria-hidden /> : reached ? <Check className="size-4" aria-hidden /> : <span className="text-xs font-semibold">{i + 1}</span>}
                </span>
                <span className={cn("text-[13px]", reached ? "font-semibold" : "text-muted-foreground")}>{label}</span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="mb-5 empty:hidden">
        <RequestResponse request={request} />
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <SectionCard title="Datos de la solicitud" bodyClassName="px-5 pb-5">
          <RequestDetailsList request={request} />
        </SectionCard>
        <SectionCard title="Seguimiento" bodyClassName="px-5 pb-5">
          <RequestTimeline request={request} />
        </SectionCard>
      </div>
    </>
  );
}
