/**
 * "Mis solicitudes" ("/alumno/tramites"): el historial de trámites del alumno
 * (lo que en SIATCE es "Respuestas e impresión de comprobantes").
 *
 *  - Lista agrupada: trámite, folio y fecha, la respuesta de Control Escolar,
 *    su estado en pastilla y el comprobante en PDF.
 *  - Columna lateral: ficha del alumno y otros servicios (baja de materia,
 *    contraseña y datos, tutor) como lista estilo Ajustes.
 *
 * El título y las píldoras los pone el layout de la sección. `?enviadas=TR-…`
 * llega desde el carrito de documentos y muestra un aviso con los folios.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeftRight, CircleCheck, FileDown, FileText, KeyRound, UsersRound } from "lucide-react";

import { Chip, EmptyNote, IconTile, Row, RowList, SectionCard, type ChipTone } from "@/components/portal/ui/primitives";
import { REQUEST_STATUS, responseNote } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { formatDate } from "@/lib/format";
import { getRequestCatalog, getStudentProfile, getStudentRequests } from "@/services/student";
import type { RequestCatalog, RequestStatus, StudentRequest } from "@/types/requests";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mis solicitudes" };

interface PageProps {
  searchParams: Promise<{ enviadas?: string }>;
}

/** Color de la pastilla de cada estado. */
const STATUS_TONE: Record<RequestStatus, ChipTone> = {
  enviada: "neutral",
  "en-revision": "blue",
  aprobada: "green",
  rechazada: "red",
  cancelada: "neutral",
};

/** "2 x Constancia con horario" para documentos; el título del trámite en los demás. */
function requestLabel(r: StudentRequest, catalog: RequestCatalog): string {
  const title = catalog[r.details.type].title;
  return "copies" in r.details ? `${r.details.copies} x ${title}` : title;
}

/** Historial de solicitudes + ficha y servicios. */
export default async function StudentRequestsPage({ searchParams }: PageProps) {
  await requireRole("alumno");
  const { enviadas } = await searchParams;
  const [profile, requests, catalog] = await Promise.all([getStudentProfile(), getStudentRequests(), getRequestCatalog()]);
  // Solo se anuncian folios que de verdad son del alumno (el parámetro llega por URL)
  const sent = (enviadas ?? "").split(",").filter((id) => requests.some((r) => r.id === id));

  return (
    <div className="flex flex-col gap-5">
      {sent.length > 0 && (
        <div role="status" className="st-surface st-rise flex gap-3 border-l-4 border-[#1e7b4f] p-4 dark:border-emerald-400">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-[#1e7b4f] dark:text-emerald-400" aria-hidden />
          <div>
            <p className="text-[15px] font-semibold">{sent.length === 1 ? "Se registró tu solicitud" : `Se registraron ${sent.length} solicitudes`}</p>
            <p className="text-[13px] text-muted-foreground">
              Folios {sent.join(", ")}. No necesitas pagar antes de recibir tus documentos: basta con el comprobante de cada trámite.
            </p>
          </div>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_320px]">
        {/* --- Historial --- */}
        <SectionCard title="Mis solicitudes" bodyClassName="pb-1.5">
          {requests.length === 0 ? (
            <EmptyNote icon={FileText} title="Aún no tienes solicitudes" description="Elige Documentos, Aclaraciones o Credencial para empezar." />
          ) : (
            <RowList className="border-t border-border">
              {requests.map((r) => {
                const note = responseNote(r.history);
                return (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                    <Link href={`/alumno/tramites/${r.id}`} className="min-w-0 flex-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
                      <span className="block truncate text-[15px] font-semibold hover:underline">{requestLabel(r, catalog)}</span>
                      <span className="block text-[13px] text-muted-foreground tabular-nums">
                        {r.id} · {formatDate(r.createdAt)}
                      </span>
                      <span className="block truncate text-[13px] text-foreground/75" title={note}>
                        {note ?? "Sin respuesta todavía"}
                      </span>
                    </Link>
                    <Chip tone={STATUS_TONE[r.status]}>{REQUEST_STATUS[r.status].label}</Chip>
                    {/* Descarga directa: el Route Handler reenvía el PDF de la API */}
                    <a
                      href={`/api/tramites/${r.id}/comprobante`}
                      aria-label={`Comprobante de ${r.id}`}
                      className="st-press flex size-8 shrink-0 items-center justify-center rounded-full text-primary hover:bg-primary/10"
                    >
                      <FileDown className="size-[18px]" aria-hidden />
                    </a>
                  </li>
                );
              })}
            </RowList>
          )}
        </SectionCard>

        {/* --- Ficha y servicios --- */}
        <aside className="st-stagger flex flex-col gap-5">
          {profile && (
            <SectionCard title="Tu ficha" bodyClassName="pb-1.5">
              <dl className="border-t border-border text-sm">
                {[
                  ["Código", profile.code],
                  ["Ingreso", profile.admissionCalendar],
                  ["Carrera", profile.career],
                  ["Semestre", `${profile.currentSemester}.º`],
                  ["Estatus", profile.status],
                ].map(([label, value], i) => (
                  <div key={label} className={`ml-5 flex justify-between gap-4 py-2.5 pr-5 ${i > 0 ? "border-t border-border" : ""}`}>
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-right font-medium [overflow-wrap:anywhere] tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            </SectionCard>
          )}
          <section className="st-surface overflow-hidden py-1.5">
            <RowList>
              <Row
                href="/alumno/tramites/nuevo?tipo=baja-materia"
                leading={<IconTile icon={ArrowLeftRight} className="bg-[#b3261e]" />}
                title="Baja de materia"
                subtitle="Del calendario en curso"
                chevron
              />
              <Row href="/alumno/perfil" leading={<IconTile icon={KeyRound} className="bg-slate-600" />} title="Contraseña y datos" subtitle="Correo alterno y teléfonos" chevron />
              <Row href="/alumno/tutor" leading={<IconTile icon={UsersRound} className="bg-[#0e7c86]" />} title="Tu tutor" subtitle="Escríbele sobre tu trayectoria" chevron />
            </RowList>
          </section>
        </aside>
      </div>
    </div>
  );
}
