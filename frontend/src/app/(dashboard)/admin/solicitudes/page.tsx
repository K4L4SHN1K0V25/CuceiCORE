/**
 * Bandeja de solicitudes ("/admin/solicitudes"), igual al mockup: la lista a
 * la izquierda y, mientras no se elige una, una invitación a seleccionarla en
 * el panel derecho. Filtros por URL: ver `RequestsSplit`.
 */
import type { Metadata } from "next";
import { Inbox } from "lucide-react";

import { RequestsSplit, type InboxFilters } from "@/components/admin/requests-split";
import { requireRole } from "@/lib/auth/dal";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Solicitudes · Administrativo" };

interface PageProps {
  searchParams: Promise<InboxFilters>;
}

export default async function AdminRequestsPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const filters = await searchParams;

  return (
    <RequestsSplit filters={filters}>
      {/* Panel vacío: ícono grande y la instrucción, centrados */}
      <div className="st-fade flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <span className="flex size-16 items-center justify-center rounded-[20px] bg-primary/10 text-primary">
          <Inbox className="size-8" aria-hidden />
        </span>
        <p className="text-[17px] font-semibold">Elige una solicitud</p>
        <p className="max-w-xs text-[13px] text-muted-foreground">Selecciónala en la lista para revisar sus datos, el expediente del alumno y resolverla.</p>
      </div>
    </RequestsSplit>
  );
}
