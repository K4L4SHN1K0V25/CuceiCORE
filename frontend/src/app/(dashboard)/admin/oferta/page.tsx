/**
 * Oferta académica ("/admin/oferta").
 *
 * El administrativo arma desde aquí los grupos del calendario a partir de la
 * malla (botón "Crear grupos") y los revisa en dos vistas:
 *  - Grupos: por semestre de la malla, con profesor, horario, cupo,
 *    inscritos, lugares liberados y la respuesta del profesor.
 *  - Propuestas (`?vista=propuestas`): horarios que propusieron los
 *    profesores, con el horario actual al lado y el botón para resolverlas.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, LayoutGrid, Plus } from "lucide-react";

import { ProposalDecision } from "@/components/admin/offer-parts";
import { Chip, CourseBadge, EmptyNote, GroupLabel, LargeTitle, Row, RowList, SectionCard } from "@/components/portal/ui/primitives";
import { ASSIGNMENT_STATUS } from "@/config/offer";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime, formatSessions } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getAdminGroups } from "@/services/admin";
import { getCurrentCalendar } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Oferta académica · Administrativo" };

interface PageProps {
  searchParams: Promise<{ vista?: string; creados?: string }>;
}

/** Píldora de vista (activa en tinta oscura), igual que los filtros de Problemáticas. */
const PILL = "st-press flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap";

export default async function AdminOfferPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const { vista, creados } = await searchParams;
  const [groups, calendar] = await Promise.all([getAdminGroups(), getCurrentCalendar()]);
  const proposals = groups.filter((g) => g.proposal?.status === "pendiente");
  const showProposals = vista === "propuestas";
  const pending = groups.filter((g) => g.assignmentStatus === "pendiente").length;
  const semesters = [...new Set(groups.map((g) => g.course.semester))].sort((a, b) => a - b);

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-5">
      <LargeTitle
        eyebrow={`Calendario ${calendar} · ${groups.length} grupos · ${pending} por aceptar`}
        title="Oferta académica"
        className="mb-0"
        actions={
          <>
            <Link href="/admin/registro" className="st-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-primary/10 px-3.5 text-sm font-semibold text-primary">
              <CalendarClock className="size-4" aria-hidden /> Registro y turnos
            </Link>
            <Link href="/admin/oferta/nueva" className="st-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-primary px-3.5 text-sm font-semibold text-primary-foreground">
              <Plus className="size-4" aria-hidden /> Crear grupos
            </Link>
          </>
        }
      />

      {creados && (
        <p role="status" className="rounded-xl bg-[#1e7b4f]/10 px-4 py-3 text-[13px] text-[#17633f] dark:text-emerald-300">
          Se {creados === "1" ? "creó 1 grupo" : `crearon ${creados} grupos`}. Cada profesor recibió un aviso para aceptarlo o proponer otro horario.
        </p>
      )}

      {/* --- Vista --- */}
      <nav aria-label="Vista de la oferta">
        <ul className="flex gap-2">
          <li>
            <Link href="/admin/oferta" aria-current={!showProposals ? "page" : undefined} className={cn(PILL, !showProposals ? "bg-[var(--st-ink)] text-background" : "bg-card shadow-[0_0_0_0.5px_var(--border)] hover:bg-foreground/[0.04]")}>
              Grupos <span className="tabular-nums opacity-70">{groups.length}</span>
            </Link>
          </li>
          <li>
            <Link href="/admin/oferta?vista=propuestas" aria-current={showProposals ? "page" : undefined} className={cn(PILL, showProposals ? "bg-[var(--st-ink)] text-background" : "bg-card shadow-[0_0_0_0.5px_var(--border)] hover:bg-foreground/[0.04]")}>
              Propuestas <span className="tabular-nums opacity-70">{proposals.length}</span>
            </Link>
          </li>
        </ul>
      </nav>

      {showProposals ? (
        proposals.length === 0 ? (
          <div className="st-surface">
            <EmptyNote icon={CalendarClock} title="Sin propuestas pendientes" description="Cuando un profesor proponga otro horario aparecerá aquí." />
          </div>
        ) : (
          <div className="st-stagger grid gap-4 md:grid-cols-2">
            {proposals.map((g) => (
              <section key={g.group.id} className="st-surface flex flex-col gap-3 p-5">
                <div>
                  <h2 className="text-[15px] font-semibold">
                    {g.course.name} · {g.group.section}
                  </h2>
                  <p className="text-[13px] text-muted-foreground">
                    NRC {g.group.id} · {g.professor?.name} · {formatDateTime(g.proposal!.createdAt)}
                  </p>
                </div>
                <dl className="grid gap-2 text-[13px]">
                  <div className="rounded-lg bg-foreground/[0.04] px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Horario actual</dt>
                    <dd>{formatSessions(g.group.sessions)}</dd>
                  </div>
                  <div className="rounded-lg bg-violet-600/10 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Propuesto</dt>
                    <dd className="font-medium">{formatSessions(g.proposal!.sessions)}</dd>
                  </div>
                  <div className="px-1">
                    <dt className="text-xs text-muted-foreground">Motivo</dt>
                    <dd>{g.proposal!.note}</dd>
                  </div>
                </dl>
                <ProposalDecision groupId={g.group.id} />
              </section>
            ))}
          </div>
        )
      ) : groups.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={LayoutGrid} title="Aún no hay grupos" description="Crea los grupos del calendario desde la malla y asígnalos a sus profesores." />
        </div>
      ) : (
        <SectionCard bodyClassName="pb-1">
          {semesters.map((semester) => (
            <div key={semester}>
              <GroupLabel>{semester}.º semestre</GroupLabel>
              <RowList>
                {groups
                  .filter((g) => g.course.semester === semester)
                  .map((g) => {
                    const status = ASSIGNMENT_STATUS[g.assignmentStatus];
                    return (
                      <Row
                        key={g.group.id}
                        href={`/admin/oferta/${g.group.id}`}
                        chevron
                        leading={<CourseBadge name={g.course.name} color={g.group.lms.color} size="sm" />}
                        title={
                          <>
                            {g.course.name} · {g.group.section}
                          </>
                        }
                        subtitle={`NRC ${g.group.id} · ${g.professor?.name ?? "Sin profesor"} · ${formatSessions(g.group.sessions)}`}
                        trailing={
                          <span className="flex flex-col items-end gap-1">
                            <Chip tone={g.lmsOpen ? "blue" : status.tone}>{g.lmsOpen ? "Con tablón" : status.label}</Chip>
                            <span className="text-xs text-muted-foreground tabular-nums">
                              {g.enrolled}/{g.capacity} · {g.released} liberados
                            </span>
                          </span>
                        }
                      />
                    );
                  })}
              </RowList>
            </div>
          ))}
        </SectionCard>
      )}
    </div>
  );
}
