/**
 * Registro de materias y turnos ("/admin/registro").
 *
 *  1. Periodos: cuándo abre y cierra cada uno y cuántos lugares de qué grupos
 *     libera; se puede cerrar ahora uno abierto o borrar uno programado.
 *  2. Programar periodo: tabla de grupos de la oferta para liberar lugares.
 *  3. Turnos: el sistema ordena a los alumnos por promedio general y, a los
 *     de primer semestre (sin promedio), por rifa; los agrupa en lotes con
 *     una hora de inicio cada uno. Cada alumno recibe un aviso con su turno.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ChevronLeft, Dices, Users } from "lucide-react";

import { TurnsForm, WindowActions, WindowForm } from "@/components/admin/offer-parts";
import { Chip, EmptyNote, LargeTitle, SectionCard } from "@/components/portal/ui/primitives";
import { WINDOW_STATUS } from "@/config/offer";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime } from "@/lib/format";
import { getAdminGroups, getAdminRegistration } from "@/services/admin";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Registro y turnos · Administrativo" };

export default async function AdminRegistrationPage() {
  await requireRole("admin");
  const [registration, groups] = await Promise.all([getAdminRegistration(), getAdminGroups()]);
  const { windows, turns, calendar } = registration;

  // Lugares ya liberados por grupo en todos los periodos (para saber cuántos quedan por liberar).
  const releasedElsewhere: Record<string, number> = {};
  for (const w of windows) for (const r of w.releases) releasedElsewhere[r.groupId] = (releasedElsewhere[r.groupId] ?? 0) + r.seats;
  const firstOpen = windows.find((w) => w.status !== "cerrado")?.opensAt ?? new Date().toISOString();
  const byRaffle = turns.filter((t) => t.byRaffle).length;
  const batches = new Set(turns.map((t) => t.opensAt)).size;

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-5">
      <div>
        <Link href="/admin/oferta" className="mb-3 inline-flex items-center gap-0.5 text-[13px] text-primary hover:underline">
          <ChevronLeft className="size-4" aria-hidden /> Oferta académica
        </Link>
        <LargeTitle className="mb-0" eyebrow={`Calendario ${calendar} · ${windows.length} periodos · ${turns.length} alumnos con turno`} title="Registro y turnos" />
      </div>

      {/* --- Periodos programados --- */}
      <SectionCard title="Periodos" bodyClassName="border-t border-border">
        {windows.length === 0 ? (
          <EmptyNote icon={CalendarClock} title="Sin periodos" description="Programa un periodo para que los alumnos agenden en su turno." />
        ) : (
          <ul className="st-stagger divide-y divide-border">
            {windows.map((w) => {
              const status = WINDOW_STATUS[w.status];
              const seats = w.releases.reduce((sum, r) => sum + r.seats, 0);
              return (
                <li key={w.id} className="flex flex-col gap-2 px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-[15px] font-semibold">
                      {w.label} <Chip tone={status.tone}>{status.label}</Chip>
                    </p>
                    <WindowActions window={w} />
                  </div>
                  <p className="text-[13px] text-muted-foreground">
                    {formatDateTime(w.opensAt)} → {formatDateTime(w.closesAt)} · {seats} lugares en {w.releases.length} grupos
                  </p>
                  <details className="text-[13px]">
                    <summary className="cursor-pointer text-primary">Ver lugares por grupo</summary>
                    <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                      {w.releases.map((r) => (
                        <li key={r.groupId} className="flex justify-between gap-2 rounded-lg bg-foreground/[0.04] px-3 py-1.5">
                          <span className="truncate">
                            {r.courseName} · {r.section}
                          </span>
                          <span className="shrink-0 tabular-nums">{r.seats}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      {/* --- Programar periodo --- */}
      <SectionCard title="Programar periodo" bodyClassName="border-t border-border p-5">
        {groups.length === 0 ? (
          <EmptyNote icon={CalendarClock} title="Primero crea grupos" description="Los periodos liberan lugares de los grupos de la oferta." />
        ) : (
          <WindowForm key={windows.length} groups={groups} releasedElsewhere={releasedElsewhere} />
        )}
      </SectionCard>

      {/* --- Turnos --- */}
      <SectionCard title="Turnos" bodyClassName="border-t border-border">
        <div className="flex flex-col gap-3 p-5">
          <p className="flex items-start gap-2 text-[13px] text-muted-foreground">
            <Dices className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            Orden automático: primero por promedio general (empate: más créditos) y al final, por rifa, los alumnos de primer semestre que aún no tienen promedio.
            La rifa se conserva al regenerar, salvo que marques volver a rifar.
          </p>
          <TurnsForm defaultStart={firstOpen} hasTurns={turns.length > 0} />
        </div>
        {turns.length === 0 ? (
          <EmptyNote icon={Users} title="Aún no hay turnos" className="border-t border-border" />
        ) : (
          <div className="border-t border-border">
            <p className="px-5 pt-3 text-[13px] text-muted-foreground">
              {turns.length} alumnos en {batches} {batches === 1 ? "turno" : "turnos"} · {byRaffle} por rifa
            </p>
            <div className="overflow-x-auto px-5 pb-4">
              <table className="mt-2 w-full text-[13px]">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">Alumno</th>
                    <th className="py-2 pr-3 font-medium">Semestre</th>
                    <th className="py-2 pr-3 font-medium">Promedio</th>
                    <th className="py-2 font-medium">Turno</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {turns.map((t) => (
                    <tr key={t.student.code}>
                      <td className="py-2 pr-3 tabular-nums">{t.position}</td>
                      <td className="py-2 pr-3">
                        {t.student.name} <span className="font-mono text-xs text-muted-foreground">{t.student.code}</span>
                      </td>
                      <td className="py-2 pr-3 tabular-nums">{t.semester ?? "—"}</td>
                      <td className="py-2 pr-3">{t.byRaffle ? <Chip tone="violet">Rifa</Chip> : <span className="tabular-nums">{t.average?.toFixed(2)}</span>}</td>
                      <td className="py-2 whitespace-nowrap">{formatDateTime(t.opensAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
