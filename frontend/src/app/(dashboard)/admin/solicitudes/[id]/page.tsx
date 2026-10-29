/**
 * Detalle de una solicitud en el portal administrativo
 * ("/admin/solicitudes/[id]", donde id es el folio).
 *
 * Columna principal:
 *  - Datos capturados por el alumno.
 *  - En altas y bajas: validación del movimiento contra la situación actual
 *    del alumno (cupo, traslapes, inscripción) y el horario del grupo.
 *  - Seguimiento (historial de estados).
 * Columna lateral:
 *  - Resolución: "Tomar" (si está enviada), "Aprobar" y "Rechazar"; o el
 *    resultado si ya se cerró.
 *  - Expediente del alumno con sus otras solicitudes y casos.
 * Si el folio no existe, responde con 404.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, CircleX, Plus } from "lucide-react";

import { RequestDeadline } from "@/components/admin/request-deadline";
import { RequestResolution } from "@/components/admin/request-resolution";
import { StudentSnapshotCard } from "@/components/admin/student-snapshot-card";
import { TakeRequestButton } from "@/components/admin/take-request-button";
import { RequestDetailsList, RequestTimeline } from "@/components/shared/request-info";
import { RequestStatusBadge } from "@/components/shared/status-badges";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
}

/** Título dinámico con el folio. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Solicitud ${id} · Administrativo` };
}

/** Comentario sugerido al aprobar, según el trámite y el formato de entrega ('' = lo escribe el administrativo). */
function approveHint(request: StudentRequest, check: EnrollmentCheck | null): string {
  const d = request.details;
  if (d.type === "alta-materia") {
    return `Se registró tu alta en ${check?.course.name} (${check?.section}, NRC ${d.groupId}). Ya aparece en tu horario y en tus clases.`;
  }
  if (d.type === "baja-materia") {
    return `Se registró tu baja de ${check?.course.name} (NRC ${d.groupId}). La materia ya no aparece en tu horario.`;
  }
  if (d.type === "credencial") {
    return "Tus documentos son correctos. Recoge tu credencial en la ventanilla de Control Escolar en 10 días hábiles, de 9:00 a 17:00.";
  }
  if (!("format" in d)) return "";
  return d.format === "digital" && hasPrintableDocument(d.type)
    ? "Tu documento ya está disponible para consulta e impresión en la plataforma."
    : "Recoge tu documento impreso en la ventanilla de Control Escolar a partir del siguiente día hábil, de 9:00 a 17:00, con tu comprobante de trámite.";
}

/** Texto del diálogo de aprobación que explica el cambio que se aplicará al grupo. */
function approveEffect(studentName: string, check: EnrollmentCheck | null): string | undefined {
  if (!check) return undefined;
  return check.kind === "alta"
    ? `Se inscribirá a ${studentName} en ${check.course.name} (${check.section}, NRC ${check.groupId}). El grupo aparecerá en su horario y en sus clases.`
    : `Se dará de baja a ${studentName} de ${check.course.name} (NRC ${check.groupId}). Dejará de aparecer en la lista del grupo; sus entregas se conservan.`;
}

/** Detalle, validación y resolución de una solicitud. */
export default async function AdminRequestDetailPage({ params }: PageProps) {
  const { id } = await params;
  await requireRole("admin");
  const view = await getAdminRequest(id);
  if (!view) notFound();

  const { request } = view;
  const check = await getEnrollmentCheck(request.id);
  const snapshot = await getStudentSnapshot(request.studentCode);
  const lastEvent = request.history.at(-1)!;

  return (
    <>
      <Link href="/admin/solicitudes" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Solicitudes
      </Link>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-sm text-muted-foreground">{request.id}</p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">{view.typeTitle}</h1>
          <p className="text-sm text-muted-foreground">
            {view.studentName} · {view.area}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <RequestStatusBadge status={request.status} />
            <RequestDeadline {...view} />
          </div>
        </div>
      </div>

      {/* grid-cols-1 (minmax(0,1fr)) evita que los textos con truncate ensanchen la columna en móvil */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {/* --- Datos de la solicitud --- */}
          <Card>
            <CardHeader>
              <CardTitle>Datos de la solicitud</CardTitle>
            </CardHeader>
            <CardContent>
              <RequestDetailsList request={request} />
            </CardContent>
          </Card>

          {/* --- Validación de alta o baja --- */}
          {check && (
            <Card>
              <CardHeader>
                <CardTitle>Validación del movimiento</CardTitle>
                <CardDescription>
                  {view.isActive
                    ? "Se revisa con la situación actual del alumno; al aprobar, el cambio se aplica al grupo automáticamente."
                    : "Situación actual del grupo y del alumno."}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="font-medium">
                    {check.course.key} · {check.course.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {check.section} · NRC {check.groupId} · {check.professorName}
                    {check.seatsLeft !== null && ` · ${check.seatsLeft} ${check.seatsLeft === 1 ? "lugar disponible" : "lugares disponibles"}`}
                  </p>
                  {check.sessions.length > 0 && (
                    <ul className="mt-2 flex flex-col gap-0.5 text-xs tabular-nums">
                      {check.sessions.map((s) => (
                        <li key={`${s.day}-${s.start}`}>
                          {WEEKDAY_NAMES[s.day]} {s.start}–{s.end} · {s.room}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {/* Las reglas solo tienen sentido mientras la solicitud sigue activa */}
                {view.isActive && (
                  <ul className="flex flex-col gap-2">
                    {check.checks.map((c) => (
                      <li key={c.label} className="flex items-start gap-2">
                        {c.ok ? (
                          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Cumple" />
                        ) : (
                          <CircleX className="mt-0.5 size-4 shrink-0 text-destructive" aria-label="No cumple" />
                        )}
                        <span className={cn(!c.ok && "text-destructive")}>{c.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}

          {/* --- Historial --- */}
          <Card>
            <CardHeader>
              <CardTitle>Seguimiento</CardTitle>
            </CardHeader>
            <CardContent>
              <RequestTimeline request={request} />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          {/* --- Resolución --- */}
          <Card>
            <CardHeader>
              <CardTitle>Resolución</CardTitle>
              {view.isActive && (
                <CardDescription>
                  {request.status === "enviada"
                    ? "Toma la solicitud para indicar al alumno que ya está en revisión, o resuélvela directamente."
                    : "Aprueba o rechaza la solicitud. El alumno verá tu comentario."}
                </CardDescription>
              )}
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {view.isActive ? (
                <>
                  {request.status === "enviada" && <TakeRequestButton requestId={request.id} variant="outline" />}
                  <RequestResolution
                    requestId={request.id}
                    approveHint={approveHint(request, check)}
                    effect={approveEffect(view.studentName, check)}
                    canApprove={!check || check.canApply}
                    answerRequired={view.category === "aclaracion" || view.category === "credencial"}
                  />
                  {check && !check.canApply && (
                    <p className="text-xs text-destructive">El movimiento ya no se puede aplicar; solo es posible rechazarlo.</p>
                  )}
                </>
              ) : (
                <div className="text-sm">
                  <RequestStatusBadge status={request.status} />
                  <p className="mt-2 text-xs text-muted-foreground">
                    {formatDateTime(lastEvent.at)} · {lastEvent.by}
                  </p>
                  {lastEvent.note && <p className="mt-2 rounded-md bg-muted/60 p-2">{lastEvent.note}</p>}
                  {request.status === "aprobada" && hasPrintableDocument(request.details.type) && (
                      <p className="mt-2 text-xs text-muted-foreground">El alumno ya puede consultar e imprimir el documento en su portal.</p>
                    )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* --- Expediente --- */}
          {snapshot && (
            <StudentSnapshotCard
              snapshot={snapshot}
              requests={(await getRequestsOfStudent(request.studentCode)).filter((v) => v.request.id !== request.id)}
              cases={await getCasesOfStudent(request.studentCode)}
            />
          )}
          <Link
            href={`/admin/problematicas/nuevo?alumno=${request.studentCode}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Plus /> Abrir caso para este alumno
          </Link>
        </div>
      </div>
    </>
  );
}
