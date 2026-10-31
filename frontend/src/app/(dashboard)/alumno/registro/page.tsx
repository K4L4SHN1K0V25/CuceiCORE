/**
 * "Armar horario" ("/alumno/registro").
 *
 * Arriba, el estado del registro: periodo (abre y cierra), turno del alumno
 * (lugar, por promedio o por rifa, y cuándo empieza) y si ya puede agendar.
 * Debajo, el armador `ScheduleBuilder` con la oferta que liberó Control
 * Escolar (lugares que quedan y choques con su horario) y la vista de la semana.
 */
import type { Metadata } from "next";
import { CalendarClock, Dices, Trophy } from "lucide-react";

import { Chip, LargeTitle } from "@/components/portal/ui/primitives";
import { ScheduleBuilder } from "@/components/student/schedule-builder";
import { WINDOW_STATUS } from "@/config/offer";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime, formatRelative } from "@/lib/format";
import { getCurrentCalendar, getRegistration, getSchedule } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Armar horario" };

export default async function StudentRegistrationPage() {
  await requireRole("alumno");
  const [registration, current, calendar] = await Promise.all([getRegistration(), getSchedule(), getCurrentCalendar()]);
  const { window: w, turn, canRegister, reason } = registration;
  const now = new Date();

  return (
    <>
      <LargeTitle eyebrow={`Calendario ${calendar} · un grupo por materia; los que no tienen lugares o chocan con tu horario se bloquean`} title="Armar horario" />

      {/* --- Estado del registro --- */}
      <section className="st-surface st-rise mb-6 grid gap-4 p-5 sm:grid-cols-3" aria-label="Estado del registro">
        <div className="flex gap-3">
          <CalendarClock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <div>
            <p className="flex items-center gap-2 text-[15px] font-semibold">
              {w ? w.label : "Sin periodo de registro"}
              {w && <Chip tone={WINDOW_STATUS[w.status].tone}>{WINDOW_STATUS[w.status].label}</Chip>}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {w ? `${formatDateTime(w.opensAt)} → ${formatDateTime(w.closesAt)}` : "Control Escolar avisará cuándo abre."}
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          {turn?.byRaffle ? <Dices className="mt-0.5 size-5 shrink-0 text-violet-600" aria-hidden /> : <Trophy className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />}
          <div>
            <p className="text-[15px] font-semibold">{turn ? `Tu turno: ${formatDateTime(turn.opensAt)}` : "Aún sin turno"}</p>
            <p className="text-[13px] text-muted-foreground">
              {turn
                ? `Lugar ${turn.position} de ${turn.total} · ${turn.byRaffle ? "asignado por rifa (primer semestre)" : `por tu promedio de ${turn.average?.toFixed(2)}`}`
                : "Los turnos se dan por promedio general; en primer semestre, por rifa."}
            </p>
          </div>
        </div>
        <div className="flex flex-col justify-center gap-1 sm:items-end sm:text-right">
          {canRegister ? (
            <Chip tone="green">Ya puedes agendar</Chip>
          ) : (
            <>
              <Chip tone="amber">Aún no puedes agendar</Chip>
              <p className="text-[13px] text-muted-foreground">
                {reason}
                {turn && reason === "Tu turno todavía no empieza." && ` Empieza ${formatRelative(turn.opensAt, now)}.`}
              </p>
            </>
          )}
        </div>
      </section>

      <ScheduleBuilder offer={registration.offer} current={current} calendar={calendar} canRegister={canRegister} registeredIds={registration.registeredIds} />
    </>
  );
}
