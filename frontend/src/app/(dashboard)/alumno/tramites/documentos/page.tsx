/**
 * "Documentos" ("/alumno/tramites/documentos"), igual al mockup: la lista de
 * documentos con su botón +/✓, el carrito fijo a la derecha y, debajo, las
 * solicitudes recientes. Arriba, una nota con las reglas de SIATCE (costo a la
 * orden de pago y horario de ventanilla). `?tipo=` deja ese documento marcado.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Info } from "lucide-react";

import { DocumentCart } from "@/components/student/document-cart";
import { Chip, type ChipTone } from "@/components/portal/ui/primitives";
import { DOCUMENT_TYPES, REQUEST_STATUS } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { getRequestCatalog, getStudentRequests } from "@/services/student";
import type { DocumentType, RequestStatus } from "@/types/requests";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Solicitud de documentos" };

interface PageProps {
  searchParams: Promise<{ tipo?: string }>;
}

/** Color de la pastilla de cada estado. */
const STATUS_TONE: Record<RequestStatus, ChipTone> = {
  enviada: "neutral",
  "en-revision": "blue",
  aprobada: "green",
  rechazada: "red",
  cancelada: "neutral",
};

/** Nota, carrito y recientes. */
export default async function DocumentsPage({ searchParams }: PageProps) {
  await requireRole("alumno");
  const { tipo } = await searchParams;
  const preselected = DOCUMENT_TYPES.find((t) => t === tipo) as DocumentType | undefined;
  const [requests, catalog] = await Promise.all([getStudentRequests(), getRequestCatalog()]);
  const recent = requests.slice(0, 3);

  return (
    <>
      <p className="mb-4 flex gap-2 text-[13px] text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        Cada documento se carga a tu orden de pago; no necesitas pagarlo antes de recibirlo. Ventanilla: lunes a viernes de 09:00 a 17:00 h.
      </p>
      <DocumentCart
        catalog={catalog}
        preselected={preselected}
        asideFooter={
          recent.length > 0 && (
            <section className="st-surface overflow-hidden py-1.5">
              <h2 className="px-[18px] pt-2.5 pb-1.5 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase">Recientes</h2>
              <ul>
                {recent.map((r, i) => (
                  <li key={r.id} className={i > 0 ? "ml-[18px] border-t border-border" : undefined}>
                    <Link href={`/alumno/tramites/${r.id}`} className={`flex items-center gap-3 py-2.5 pr-[18px] hover:bg-foreground/[0.03] ${i > 0 ? "" : "pl-[18px]"}`}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{catalog[r.details.type].title}</span>
                        <span className="block text-[13px] text-muted-foreground tabular-nums">{r.id}</span>
                      </span>
                      <Chip tone={STATUS_TONE[r.status]}>{REQUEST_STATUS[r.status].label}</Chip>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        }
      />
    </>
  );
}
