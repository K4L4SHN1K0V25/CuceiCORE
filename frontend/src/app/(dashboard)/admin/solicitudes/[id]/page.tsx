/**
 * Detalle de una solicitud ("/admin/solicitudes/[id]", donde id es el folio),
 * dentro de la vista dividida de la bandeja (igual al mockup "Solicitudes"):
 *  - Barra con "Tomar", "Rechazar" y "Aprobar" (`RequestDecision`).
 *  - Folio con pastillas de estado y plazo, el trámite en título grande y la
 *    línea del alumno (nombre · código · semestre · situación).
 *  - Tarjetas "Datos del trámite" e "Historial"; en altas y bajas, la
 *    validación del movimiento contra la situación actual del alumno.
 *  - Expediente del alumno y acceso para abrirle un caso.
 *  - "Respuesta para el alumno" al pie (solo si sigue activa); si ya se
 *    resolvió, la resolución con su nota.
 * Si el folio no existe, responde con 404.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ChevronLeft, CircleX, Plus } from "lucide-react";

import { DeadlineChip, RequestStatusChip, StudentFile } from "@/components/admin/admin-parts";
import { RequestDecision } from "@/components/admin/request-decision";
import { RequestsSplit, type InboxFilters } from "@/components/admin/requests-split";
import { RequestDetailsList, RequestTimeline } from "@/components/shared/request-info";
import { hasPrintableDocument } from "@/config/request-types";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime, WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  getAdminRequest,
  getCasesOfStudent,
  getEnrollmentCheck,
  getRequestsOfStudent,
  getStudentSnapshot,
  type EnrollmentCheck,
} from "@/services/admin";
import type { StudentRequest } from "@/types/requests";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<InboxFilters>;
}

/** Título dinámico con el folio. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Solicitud ${id} · Administrativo` };
}

/** Respuesta sugerida al aprobar, según el trámite y el formato de entrega ('' = la escribe el administrativo). */
function approveHint(request: StudentRequest, check: EnrollmentCheck | null, processingDays: number): string {
  const d = request.details;
  if (d.type === "alta-materia") {
    return `Se registró tu alta en ${check?.course.name} (${check?.section}, NRC ${d.groupId}). Ya aparece en tu horario y en tus clases.`;
  }
  if (d.type === "baja-materia") {
    return `Se registró tu baja de ${check?.course.name} (NRC ${d.groupId}). La materia ya no aparece en tu horario.`;
  }
  if (d.type === "credencial") {
    return `Tus documentos son correctos. Recoge tu credencial en la ventanilla de Control Escolar en ${processingDays} días hábiles, de 9:00 a 17:00.`;
  }
  if (!("format" in d)) return "";
  return d.format === "digital" && hasPrintableDocument(d.type)
    ? "Tu documento ya está disponible para consulta e impresión en la plataforma."
    : "Recoge tu documento impreso en la ventanilla de Control Escolar a partir del siguiente día hábil, de 9:00 a 17:00, con tu comprobante de trámite.";
}

/** Efecto de aprobar un alta o una baja, para la confirmación. */
function approveEffect(studentName: string, check: EnrollmentCheck | null, request: StudentRequest): string | undefined {
  const { type } = request.details;
  if (type === "articulo-33") return `${studentName} quedará en Artículo 33 y deberá repetir la materia.`;
  if (type === "articulo-34") return `${studentName} quedará en Artículo 34, con número de dictamen: última oportunidad, solo en periodo ordinario.`;
  if (type === "articulo-35") return `Se registra la excepción del Consejo de Centro: ${studentName} se reincorpora en Artículo 34, con número de dictamen.`;
  if (type === "condonacion") return `La colegiatura del calendario en curso de ${studentName} quedará condonada.`;
  if (!check) return undefined;
  return check.kind === "alta"
    ? `Se inscribirá a ${studentName} en ${check.course.name} (${check.section}, NRC ${check.groupId}). El grupo aparecerá en su horario y en sus clases.`
    : `Se dará de baja a ${studentName} de ${check.course.name} (NRC ${check.groupId}). Dejará de aparecer en la lista del grupo; sus entregas se conservan.`;
}

export default async function AdminRequestDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  await requireRole("admin");
  const filters = await searchParams;
  const view = await getAdminRequest(id);
  if (!view) notFound();

  const { request } = view;
  const [check, snapshot, otherRequests, cases] = await Promise.all([
    getEnrollmentCheck(request.id),
    getStudentSnapshot(request.studentCode),
    getRequestsOfStudent(request.studentCode),
    getCasesOfStudent(request.studentCode),
  ]);
  const lastEvent = request.history.at(-1)!;
  const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => typeof v === "string") as [string, string][]).toString();

  return (
    <RequestsSplit filters={filters} selectedId={request.id}>
      <RequestDecision
        requestId={request.id}
        active={view.isActive}
        canTake={request.status === "enviada"}
        approveHint={approveHint(request, check, view.processingDays)}
        effect={approveEffect(view.studentName, check, request)}
        canApprove={!check || check.canApply}
        answerRequired={view.category === "aclaracion" || view.category === "articulo" || view.category === "credencial"}
        back={
          <Link href={`/admin/solicitudes${query ? `?${query}` : ""}`} className="inline-flex items-center gap-0.5 text-[13px] text-primary lg:hidden">
            <ChevronLeft className="size-4" aria-hidden /> Bandeja
          </Link>
        }
      >
        {/* --- Encabezado --- */}
        <header className="st-rise flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-muted-foreground tabular-nums">{request.id}</span>
            <RequestStatusChip status={request.status} />
            <DeadlineChip {...view} />
          </div>
          <h2 className="text-[28px] leading-tight font-bold tracking-[-0.022em]">{view.typeTitle}</h2>
          <p className="text-[13px] text-muted-foreground">
            {view.studentName} · {request.studentCode}
            {snapshot?.profile && ` · ${snapshot.profile.currentSemester}.º semestre · ${snapshot.profile.status}`} · {view.area}
          </p>
        </header>

        <div className="st-stagger grid items-start gap-4 xl:grid-cols-2">
          {/* --- Datos del trámite --- */}
          <section className="st-surface overflow-hidden rounded-[14px]">
            <h3 className="px-4 pt-3 pb-2 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase">Datos del trámite</h3>
            <div className="border-t border-border px-4 py-3">
              <RequestDetailsList request={request} />
            </div>
          </section>

          {/* --- Historial --- */}
          <section className="st-surface overflow-hidden rounded-[14px]">
            <h3 className="px-4 pt-3 pb-2 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase">Historial</h3>
            <div className="px-4 pt-1 pb-4">
              <RequestTimeline request={request} />
            </div>
          </section>

          {/* --- Validación de alta o baja --- */}
          {check && (
            <section className="st-surface overflow-hidden rounded-[14px] xl:col-span-2">
              <h3 className="px-4 pt-3 pb-2 text-xs font-semibold tracking-[0.04em] text-muted-foreground uppercase">Validación del movimiento</h3>
              <div className="flex flex-col gap-3 border-t border-border px-4 py-3 text-sm">
                <div>
                  <p className="font-semibold">
                    {check.course.key} · {check.course.name}
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    {check.section} · NRC {check.groupId} · {check.professorName}
                    {check.seatsLeft !== null && ` · ${check.seatsLeft} ${check.seatsLeft === 1 ? "lugar disponible" : "lugares disponibles"}`}
                  </p>
                  {check.sessions.length > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      {check.sessions.map((s) => `${WEEKDAY_NAMES[s.day]!.slice(0, 3)} ${s.start}–${s.end} · ${s.room}`).join("   ")}
                    </p>
                  )}
                </div>
                {/* Las reglas solo tienen sentido mientras la solicitud sigue activa */}
                {view.isActive && (
                  <ul className="grid gap-1.5 sm:grid-cols-2">
                    {check.checks.map((c) => (
                      <li key={c.label} className="flex items-start gap-2 text-[13px]">
                        {c.ok ? (
                          <CheckCircle2 className="mt-px size-4 shrink-0 text-[#1e7b4f] dark:text-emerald-400" aria-label="Cumple" />
                        ) : (
                          <CircleX className="mt-px size-4 shrink-0 text-destructive" aria-label="No cumple" />
                        )}
                        <span className={cn(!c.ok && "text-destructive")}>{c.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          {/* --- Resolución (solicitud cerrada) --- */}
          {!view.isActive && (
            <section className="st-surface flex flex-col gap-2 rounded-[14px] p-4 xl:col-span-2">
              <div className="flex items-center gap-2">
                <RequestStatusChip status={request.status} />
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(lastEvent.at)} · {lastEvent.by}
                </span>
              </div>
              {lastEvent.note && <p className="rounded-[18px] rounded-bl-[6px] bg-foreground/[0.06] px-3.5 py-2 text-sm">{lastEvent.note}</p>}
              {request.status === "aprobada" && hasPrintableDocument(request.details.type) && (
                <p className="text-xs text-muted-foreground">El alumno ya puede consultar e imprimir el documento en su portal.</p>
              )}
            </section>
          )}

          {/* --- Expediente --- */}
          {snapshot && (
            <div className="flex flex-col gap-3 xl:col-span-2">
              <StudentFile snapshot={snapshot} requests={otherRequests.filter((v) => v.request.id !== request.id)} cases={cases} />
              <Link
                href={`/admin/problematicas/nuevo?alumno=${request.studentCode}`}
                className="st-press inline-flex w-fit items-center gap-1.5 rounded-full bg-primary/10 px-4 py-2 text-[13px] font-semibold text-primary hover:bg-primary/15"
              >
                <Plus className="size-4" aria-hidden /> Abrir caso para este alumno
              </Link>
            </div>
          )}
        </div>
      </RequestDecision>
    </RequestsSplit>
  );
}
