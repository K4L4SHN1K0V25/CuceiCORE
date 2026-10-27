/**
 * Piezas de una solicitud de trámite que comparten el portal del alumno y el
 * administrativo:
 *  - `RequestDetailsList`: datos capturados (tipo, propósito, materia, NRC…),
 *    costo y fecha, como lista de definiciones.
 *  - `RequestTimeline`: historial de estados como línea de tiempo.
 * Son Server Components: la materia se busca en la malla del servidor.
 */
import { CONSTANCIA_KINDS, REQUEST_STATUS, REQUEST_TYPES } from "@/config/request-types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCourse } from "@/services/student";
import type { RequestDetails, StudentRequest } from "@/types/requests";

/** Convierte los detalles de la solicitud en pares etiqueta/valor para mostrarlos. */
async function detailRows(details: RequestDetails): Promise<[string, string][]> {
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
        ["Materia", `${details.courseKey} · ${(await getCourse(details.courseKey)).name}`],
        ["NRC", details.groupId],
        ["Motivo", details.reason],
      ];
  }
}

/** Datos de la solicitud, su costo y la fecha en que se envió. */
export async function RequestDetailsList({ request }: { request: StudentRequest }) {
  const info = REQUEST_TYPES[request.details.type];
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3 text-sm">
      {(await detailRows(request.details)).map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="[overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
      <dt className="text-muted-foreground">Costo</dt>
      <dd>{info.cost > 0 ? formatCurrency(info.cost) : "Sin costo"}</dd>
      <dt className="text-muted-foreground">Fecha de solicitud</dt>
      <dd>{formatDateTime(request.createdAt)}</dd>
    </dl>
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
