/**
 * Detalle de un caso ("/admin/problematicas/[id]", donde id es el folio).
 *
 * Columna principal:
 *  - Descripción y datos del caso (área, tema, canal, quién lo reportó).
 *  - Solución, si ya se resolvió.
 *  - Bitácora: todos los registros del más reciente al más antiguo, con la
 *    caja para agregar notas de seguimiento (solo en casos activos).
 * Columna lateral:
 *  - Gestión: estado, prioridad, responsable y fecha compromiso.
 *  - Expediente del alumno relacionado (si lo hay).
 * Si el folio no existe, responde con 404.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, CheckCircle2, CircleDot, Flag, MessageSquare, PlusCircle, UserCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { CaseManagementForm } from "@/components/admin/case-management-form";
import { CaseNoteComposer } from "@/components/admin/case-note-composer";
import { StudentSnapshotCard } from "@/components/admin/student-snapshot-card";
import { CasePriorityBadge, CaseStatusBadge } from "@/components/shared/status-badges";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CASE_CATEGORIES, CASE_CHANNELS, CASE_EVENT_LABELS } from "@/config/cases";
import { requireRole } from "@/lib/auth/dal";
import { formatDate, formatDateTime, toDateInput } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCase, getCasesOfStudent, getRequestsOfStudent, getStaffOptions, getStudentSnapshot } from "@/services/admin";
import type { CaseEventKind } from "@/types/cases";

interface PageProps {
  params: Promise<{ id: string }>;
}

/** Título dinámico con el folio. */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Caso ${id} · Administrativo` };
}

/** Ícono de cada tipo de registro de la bitácora. */
const EVENT_ICONS: Record<CaseEventKind, LucideIcon> = {
  creacion: PlusCircle,
  nota: MessageSquare,
  estado: CircleDot,
  prioridad: Flag,
  asignacion: UserCheck,
  compromiso: CalendarClock,
};

/** Detalle, bitácora y gestión de un caso. */
export default async function AdminCaseDetailPage({ params }: PageProps) {
  const { id } = await params;
  await requireRole("admin");
  const view = await getCase(id);
  if (!view) notFound();

  const { case: c, studentName, assigneeName, overdue } = view;
  const category = CASE_CATEGORIES[c.category];
  const snapshot = c.studentCode ? await getStudentSnapshot(c.studentCode) : null;
  // La bitácora se muestra de lo más reciente a lo más antiguo.
  const log = [...c.log].reverse();

  return (
    <>
      <Link href="/admin/problematicas" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "mb-3 -ml-2")}>
        <ArrowLeft /> Problemáticas
      </Link>

      <div className="mb-6">
        <p className="font-mono text-sm text-muted-foreground">{c.id}</p>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{c.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <CaseStatusBadge status={c.status} />
          <CasePriorityBadge priority={c.priority} />
          <span>
            {category.title} · {c.topic}
          </span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {/* --- Descripción --- */}
          <Card>
            <CardHeader>
              <CardTitle>Descripción</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 text-sm">
              <p className="whitespace-pre-line">{c.description}</p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t pt-4">
                <dt className="text-muted-foreground">Alumno</dt>
                <dd>{studentName ? `${studentName} · ${c.studentCode}` : "Ninguno (grupo o caso general)"}</dd>
                <dt className="text-muted-foreground">Reportado por</dt>
                <dd>{c.reportedBy}</dd>
                <dt className="text-muted-foreground">Canal</dt>
                <dd>{CASE_CHANNELS[c.channel]}</dd>
                <dt className="text-muted-foreground">Responsable</dt>
                <dd>{assigneeName ?? "Sin asignar"}</dd>
                <dt className="text-muted-foreground">Registrado</dt>
                <dd>{formatDateTime(c.createdAt)}</dd>
                <dt className="text-muted-foreground">Compromiso</dt>
                <dd className={cn(overdue && "font-medium text-destructive")}>
                  {c.dueAt ? `${formatDate(c.dueAt)}${overdue ? " (vencido)" : ""}` : "Sin fecha"}
                </dd>
              </dl>
            </CardContent>
          </Card>

          {/* --- Solución --- */}
          {c.status === "resuelto" && c.resolution && (
            <Card className="border-emerald-500/30 bg-emerald-500/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden /> Solución
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm">{c.resolution}</CardContent>
            </Card>
          )}

          {/* --- Bitácora --- */}
          <Card>
            <CardHeader>
              <CardTitle>Bitácora</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              {c.status !== "resuelto" ? (
                <CaseNoteComposer caseId={c.id} />
              ) : (
                <p className="text-xs text-muted-foreground">El caso está resuelto. Cambia su estado para reabrirlo y agregar notas.</p>
              )}
              <ol className="flex flex-col gap-4">
                {log.map((event, i) => {
                  const Icon = EVENT_ICONS[event.kind];
                  return (
                    <li key={i} className="flex gap-3">
                      <span
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-full",
                          event.kind === "nota" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground",
                        )}
                        aria-hidden
                      >
                        <Icon className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">{CASE_EVENT_LABELS[event.kind]}</span> ·{" "}
                          {formatDateTime(event.at)} · {event.by}
                        </p>
                        <p className={cn("mt-0.5 text-sm", event.kind === "nota" && "rounded-md bg-muted/60 p-2")}>{event.text}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          {/* --- Gestión --- */}
          <Card>
            <CardHeader>
              <CardTitle>Gestión del caso</CardTitle>
            </CardHeader>
            <CardContent>
              <CaseManagementForm
                caseId={c.id}
                status={c.status}
                priority={c.priority}
                assigneeCode={c.assigneeCode}
                dueDate={c.dueAt ? toDateInput(c.dueAt) : ""}
                resolution={c.resolution}
                staff={await getStaffOptions()}
              />
            </CardContent>
          </Card>

          {/* --- Expediente --- */}
          {snapshot && c.studentCode && (
            <StudentSnapshotCard
              snapshot={snapshot}
              requests={await getRequestsOfStudent(c.studentCode)}
              cases={(await getCasesOfStudent(c.studentCode)).filter((v) => v.case.id !== c.id)}
            />
          )}
        </div>
      </div>
    </>
  );
}
