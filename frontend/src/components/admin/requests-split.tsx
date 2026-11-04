/**
 * Vista dividida de la bandeja (igual al mockup "Solicitudes", estilo Mail):
 * columna de lista de 360px a la izquierda y el detalle a la derecha, ambas a
 * toda la altura de la ventana.
 *
 * Filtros por URL (los usan el menú lateral y el inicio):
 *  - `?filtro=pendientes` activas (enviadas y en revisión);
 *  - `?filtro=vencer` activas fuera de plazo o a un día de vencer;
 *  - `?filtro=resueltas` aprobadas, rechazadas y canceladas;
 *  - `?tipo=` un tipo de trámite · `?categoria=` un grupo de trámites.
 * En móvil se ve una cosa a la vez: la lista o el detalle.
 */
import { RequestsInbox, type InboxItem } from "@/components/admin/requests-inbox";
import { REQUEST_CATEGORIES, REQUEST_STATUS, REQUEST_TYPE_ORDER } from "@/config/request-types";
import { TIME_ZONE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getAdminRequests, type AdminRequestView } from "@/services/admin";
import { getRequestCatalog } from "@/services/student";
import type { RequestCategory, RequestType } from "@/types/requests";

export interface InboxFilters {
  filtro?: string;
  tipo?: string;
  categoria?: string;
}

/** Filtros del menú lateral: título de la columna y qué solicitudes incluye. */
const FILTERS: Record<string, { title: string; match: (v: AdminRequestView) => boolean }> = {
  pendientes: { title: "Pendientes", match: (v) => v.isActive },
  vencer: { title: "Por vencer", match: (v) => v.isActive && (v.overdue || v.processingDays - (v.businessDays + 1) <= 1) },
  resueltas: { title: "Resueltas", match: (v) => !v.isActive },
};

const shortDate = new Intl.DateTimeFormat("es-MX", { timeZone: TIME_ZONE, day: "numeric", month: "short" });

/** Lista + panel. `children` es el detalle; sin él se muestra la invitación a elegir una. */
export async function RequestsSplit({ filters, selectedId, children }: { filters: InboxFilters; selectedId?: string; children: React.ReactNode }) {
  const filter = filters.filtro ? FILTERS[filters.filtro] : undefined;
  const type = REQUEST_TYPE_ORDER.find((t) => t === filters.tipo) as RequestType | undefined;
  const category = (Object.keys(REQUEST_CATEGORIES) as RequestCategory[]).find((c) => c === filters.categoria);

  const all = (await getAdminRequests()).filter(
    (v) =>
      (!filter || filter.match(v)) &&
      (!type || v.request.details.type === type) &&
      (!category || v.category === category),
  );
  const items: InboxItem[] = all.map((v) => ({
    id: v.request.id,
    studentName: v.studentName,
    studentCode: v.request.studentCode,
    typeTitle: v.typeTitle,
    statusLabel: REQUEST_STATUS[v.request.status].label,
    date: shortDate.format(new Date(v.request.createdAt)).replace(".", ""),
    unread: v.request.status === "enviada",
    overdue: v.overdue,
  }));

  // Consulta que se conserva al abrir una solicitud de la lista
  const params = new URLSearchParams();
  if (filter) params.set("filtro", filters.filtro!);
  if (type) params.set("tipo", type);
  if (category) params.set("categoria", category);
  const query = params.size ? `?${params}` : "";
  const typeLabel = type ? (await getRequestCatalog())[type].title : category ? REQUEST_CATEGORIES[category].title : undefined;

  return (
    // Sangrado negativo: la vista ocupa todo el ancho y alto disponibles
    <div className="-mx-4 -mt-6 -mb-32 flex min-h-[calc(100svh-3.5rem)] sm:-mx-8 lg:-mb-12 lg:h-svh lg:min-h-0">
      <div
        className={cn(
          "w-full shrink-0 border-r border-border bg-card/40 lg:flex lg:w-[360px] lg:flex-col lg:overflow-hidden dark:bg-white/[0.02]",
          selectedId ? "hidden" : "flex flex-col",
        )}
      >
        <RequestsInbox
          title={filter?.title ?? "Solicitudes"}
          items={items}
          selectedId={selectedId}
          query={query}
          activeFilter={typeLabel ? { label: typeLabel, clearHref: filter ? `/admin/solicitudes?filtro=${filters.filtro}` : "/admin/solicitudes" } : undefined}
        />
      </div>
      <div className={cn("min-w-0 flex-1 overflow-y-auto", selectedId ? "block" : "hidden lg:block")}>{children}</div>
    </div>
  );
}
