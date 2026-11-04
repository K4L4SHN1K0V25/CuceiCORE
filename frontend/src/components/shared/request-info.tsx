/**
 * Piezas de una solicitud de trámite que comparten el portal del alumno y el
 * administrativo:
 *  - `RequestDetailsList`: datos capturados (propósito, opción, archivos,
 *    materia, NRC…), costo, referencia de pago y fecha, como lista de definiciones.
 *  - `RequestResponse`: respuesta escrita de Control Escolar, resaltada.
 *  - `RequestTimeline`: historial de estados como línea de tiempo.
 * Son Server Components: la materia se busca en la malla del servidor.
 */
import type { ReactNode } from "react";
import { MessageSquareReply } from "lucide-react";

import { INQUIRY_OPTIONS, isDocumentType, isInquiryType, REQUEST_STATUS, responseNote } from "@/config/request-types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCourse, getRequestCatalog } from "@/services/student";
import type { RequestDetails, StudentRequest } from "@/types/requests";

/** Enlace de descarga de un archivo de la solicitud (credencial). */
function FileLink({ id, label }: { id: string; label: string }) {
  return (
    <a href={`/api/archivos/${id}`} className="tap-target text-primary hover:underline">
      {label}
    </a>
  );
}

/** Convierte los detalles de la solicitud en pares etiqueta/valor para mostrarlos. */
async function detailRows(details: RequestDetails): Promise<[string, ReactNode][]> {
  if (details.type === "alta-materia" || details.type === "baja-materia") {
    return [
      ["Materia", `${details.courseKey} · ${(await getCourse(details.courseKey)).name}`],
      ["NRC", details.groupId],
      ["Motivo", details.reason],
    ];
  }
  if (details.type === "credencial") {
    return [
      ["Fotografía", <FileLink key="f" id={details.photoFileId} label="Ver fotografía" />],
      ["Firma", <FileLink key="s" id={details.signatureFileId} label="Ver firma" />],
      ["Identificación", <FileLink key="i" id={details.idCardFileId} label="Ver identificación" />],
    ];
  }
  if ("courses" in details) {
    return [
      ["Materias adeudadas", details.courses.map((c) => `${c.key} · ${c.name}`).join(", ") || "Sin materias registradas"],
      ["Escrito", details.message],
      ...(details.dictamen ? ([["Dictamen", details.dictamen]] as [string, ReactNode][]) : []),
    ];
  }
  if (isInquiryType(details.type) && "option" in details) {
    return [
      ["Opción", INQUIRY_OPTIONS[details.type][details.option] ?? details.option],
      ["Mensaje", details.message],
    ];
  }
  if ("copies" in details) {
    return [
      ["Propósito", details.purpose],
      ["Cantidad", String(details.copies)],
      ["Formato", details.format === "digital" ? "Digital (PDF)" : "Impreso en ventanilla"],
    ];
  }
  return [];
}

/** Datos de la solicitud, su costo (por la cantidad pedida), su referencia de pago y la fecha en que se envió. */
export async function RequestDetailsList({ request }: { request: StudentRequest }) {
  const info = (await getRequestCatalog())[request.details.type];
  const copies = isDocumentType(request.details.type) && "copies" in request.details ? request.details.copies : 1;
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 text-sm">
      {(await detailRows(request.details)).map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="[overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
      <dt className="text-muted-foreground">Costo</dt>
      <dd>{info.cost > 0 ? `${formatCurrency(info.cost * copies)} (se suma a la colegiatura)` : "Sin costo"}</dd>
      {request.paymentReference && (
        <>
          <dt className="text-muted-foreground">Referencia de pago</dt>
          <dd className="font-mono text-xs [overflow-wrap:anywhere]">{request.paymentReference}</dd>
        </>
      )}
      <dt className="text-muted-foreground">Fecha de solicitud</dt>
      <dd>{formatDateTime(request.createdAt)}</dd>
    </dl>
  );
}

/** Respuesta de Control Escolar (comentario al aprobar o rechazar); nada si aún no hay. */
export function RequestResponse({ request }: { request: StudentRequest }) {
  const note = responseNote(request.history);
  if (!note) return null;
  const approved = request.status === "aprobada";
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border p-4 text-sm",
        approved ? "border-emerald-500/30 bg-emerald-500/5" : "border-destructive/30 bg-destructive/5",
      )}
    >
      <MessageSquareReply className={cn("mt-0.5 size-5 shrink-0", approved ? "text-emerald-700 dark:text-emerald-300" : "text-destructive")} aria-hidden />
      <div className="min-w-0">
        <p className="font-medium">Respuesta de {request.history.at(-1)?.by}</p>
        <p className="mt-1 [overflow-wrap:anywhere]">{note}</p>
      </div>
    </div>
  );
}

/** Historial de estados, del más antiguo al más reciente; el último se resalta. */
export function RequestTimeline({ request }: { request: StudentRequest }) {
  return (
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
          {event.note && <p className="mt-1 rounded-md bg-muted/60 p-2 text-sm [overflow-wrap:anywhere]">{event.note}</p>}
        </li>
      ))}
    </ol>
  );
}
