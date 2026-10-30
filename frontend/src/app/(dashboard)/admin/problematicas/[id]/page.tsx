/**
 * Detalle de un caso ("/admin/problematicas/[id]", donde id es el folio).
 *
 * Diseño estilo Apple (mismo lenguaje que el mockup "Problemáticas"):
 *  - Migas, folio con pastillas de estado, prioridad y área, y el título grande.
 *  - Descripción con los datos clave en filas (alumno, reportó, canal,
 *    responsable, registro y compromiso); la solución en verde si se resolvió.
 *  - Bitácora: caja para agregar notas (casos activos) y la línea de tiempo;
 *    las notas van como burbujas y los cambios como eventos con ícono.
 *  - Columna lateral: gestión del caso (estado, prioridad, responsable,
 *    compromiso) y el expediente del alumno relacionado.
 * Si el folio no existe, responde con 404.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, CheckCircle2, ChevronLeft, CircleDot, Flag, MessageSquare, PlusCircle, UserCheck, type LucideIcon } from "lucide-react";

import { CaseStatusChip, PRIORITY_TONE, StudentFile } from "@/components/admin/admin-parts";
import { CaseManagementForm } from "@/components/admin/case-management-form";
import { CaseNoteComposer } from "@/components/admin/case-note-composer";
import { Chip, SectionCard } from "@/components/portal/ui/primitives";
import { CASE_CATEGORIES, CASE_CHANNELS, CASE_EVENT_LABELS, CASE_PRIORITY } from "@/config/cases";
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

export default async function AdminCaseDetailPage({ params }: PageProps) {
  const { id } = await params;
  await requireRole("admin");
  const view = await getCase(id);
  if (!view) notFound();

  const { case: c, studentName, assigneeName, overdue } = view;
  const category = CASE_CATEGORIES[c.category];
  const [snapshot, staff, requests, cases] = await Promise.all([
    c.studentCode ? getStudentSnapshot(c.studentCode) : null,
    getStaffOptions(),
    c.studentCode ? getRequestsOfStudent(c.studentCode) : [],
    c.studentCode ? getCasesOfStudent(c.studentCode) : [],
  ]);
  // La bitácora se muestra de lo más reciente a lo más antiguo
  const log = [...c.log].reverse();
  const facts: [string, React.ReactNode][] = [
    ["Alumno", studentName ? `${studentName} · ${c.studentCode}` : "Ninguno (grupo o caso general)"],
    ["Reportado por", c.reportedBy],
    ["Canal", CASE_CHANNELS[c.channel]],
    ["Responsable", assigneeName ?? <span className="text-[#8a4a00] dark:text-amber-300">Sin asignar</span>],
    ["Registrado", formatDateTime(c.createdAt)],
    ["Compromiso", <span key="c" className={cn(overdue && "font-semibold text-destructive")}>{c.dueAt ? `${formatDate(c.dueAt)}${overdue ? " · vencido" : ""}` : "Sin fecha"}</span>],
  ];

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-5">
      <Link href="/admin/problematicas" className="inline-flex w-fit items-center gap-0.5 text-[13px] text-primary hover:underline">
        <ChevronLeft className="size-4" aria-hidden /> Problemáticas
      </Link>

      <header className="st-rise flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-muted-foreground tabular-nums">{c.id}</span>
          <CaseStatusChip status={c.status} />
          <Chip tone={PRIORITY_TONE[c.priority]}>{CASE_PRIORITY[c.priority].label}</Chip>
          <span className="text-[13px] text-muted-foreground">
            {category.title} · {c.topic}
          </span>
        </div>
        <h1 className="text-[28px] leading-[1.1] font-bold tracking-[-0.024em] sm:text-[34px]">{c.title}</h1>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <div className="st-stagger flex min-w-0 flex-col gap-5">
          {/* --- Descripción --- */}
          <SectionCard title="Descripción" bodyClassName="pb-1.5">
            <p className="px-5 pb-4 text-[15px] leading-relaxed whitespace-pre-line">{c.description}</p>
            <dl className="border-t border-border text-sm">
              {facts.map(([label, value], i) => (
                <div key={label} className={cn("ml-5 flex justify-between gap-4 py-2.5 pr-5", i > 0 && "border-t border-border")}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </SectionCard>

          {/* --- Solución --- */}
          {c.status === "resuelto" && c.resolution && (
            <section className="flex gap-3 rounded-2xl bg-[#1e7b4f]/10 p-5 dark:bg-emerald-400/10">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[#1e7b4f] dark:text-emerald-400" aria-hidden />
              <div>
                <h2 className="text-[15px] font-semibold">Solución</h2>
                <p className="mt-1 text-sm">{c.resolution}</p>
              </div>
            </section>
          )}

          {/* --- Bitácora --- */}
          <SectionCard title="Bitácora" bodyClassName="flex flex-col gap-6 px-5 pb-5">
            {c.status !== "resuelto" ? (
              <CaseNoteComposer caseId={c.id} />
            ) : (
              <p className="text-[13px] text-muted-foreground">El caso está resuelto. Cambia su estado para reabrirlo y agregar notas.</p>
            )}
            <ol className="relative flex flex-col gap-4 border-l border-border pl-6">
              {log.map((event, i) => {
                const Icon = EVENT_ICONS[event.kind];
                const note = event.kind === "nota";
                return (
                  <li key={i} className="relative">
                    <span
                      aria-hidden
                      className={cn(
                        "absolute top-0 -left-[37px] flex size-6 items-center justify-center rounded-full ring-4 ring-card",
                        note ? "bg-primary text-primary-foreground" : "bg-foreground/[0.08] text-muted-foreground",
                      )}
                    >
                      <Icon className="size-3" />
                    </span>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">{CASE_EVENT_LABELS[event.kind]}</span> · {formatDateTime(event.at)} · {event.by}
                    </p>
                    {/* Las notas van como burbuja; los cambios como texto simple */}
                    <p className={cn("mt-1 text-sm", note && "w-fit max-w-full rounded-[18px] rounded-tl-[6px] bg-foreground/[0.06] px-3.5 py-2")}>{event.text}</p>
                  </li>
                );
              })}
            </ol>
          </SectionCard>
        </div>

        {/* --- Gestión y expediente --- */}
        <aside className="st-stagger flex flex-col gap-5 lg:sticky lg:top-6">
          <SectionCard title="Gestión del caso" bodyClassName="px-5 pb-5">
            <CaseManagementForm
              caseId={c.id}
              status={c.status}
              priority={c.priority}
              assigneeCode={c.assigneeCode}
              dueDate={c.dueAt ? toDateInput(c.dueAt) : ""}
              resolution={c.resolution}
              staff={staff}
            />
          </SectionCard>
          {snapshot && <StudentFile snapshot={snapshot} requests={requests} cases={cases.filter((v) => v.case.id !== c.id)} />}
        </aside>
      </div>
    </div>
  );
}
