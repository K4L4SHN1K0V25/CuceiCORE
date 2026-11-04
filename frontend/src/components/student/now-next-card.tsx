/**
 * Bloques "Hoy" del inicio del alumno.
 *
 *  - `TodayCard` (escritorio y tableta): lista de las clases del día con la
 *    hora en columna, la franja de color de la materia y, a la derecha,
 *    "Ahora" (dorado, con la fila teñida), "En 25 min" o "Terminó".
 *  - `NowCard` (móvil): tarjeta marino con la clase en curso o la siguiente,
 *    una barra de avance de la sesión y cuál viene después.
 *
 * Server Components: la hora se calcula en la zona de Guadalajara al pedir la
 * página, así que los tiempos se actualizan al recargar o navegar.
 */
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";

import { RoomMapLink } from "@/components/campus/room-map-link";
import { Chip, EmptyNote, ProgressBar, SectionCard } from "@/components/portal/ui/primitives";
import { placeFromRoom } from "@/config/campus";
import { CLASS_COLORS } from "@/config/class-colors";
import { toMinutes } from "@/lib/academic";
import { cn } from "@/lib/utils";
import type { ScheduleEntry } from "@/types/academic";

interface TodayProps {
  /** Sesiones de hoy (de cualquier orden). */
  todaySessions: ScheduleEntry[];
  /** Minutos transcurridos del día en la zona institucional. */
  nowMinutes: number;
}

/** Ordena las sesiones y ubica la actual (o la siguiente) y la posterior. */
function plan(todaySessions: ScheduleEntry[], nowMinutes: number) {
  const sorted = [...todaySessions].sort((a, b) => toMinutes(a.session.start) - toMinutes(b.session.start));
  const isCurrent = (e: ScheduleEntry) => toMinutes(e.session.start) <= nowMinutes && nowMinutes < toMinutes(e.session.end);
  const current = sorted.find(isCurrent);
  const entry = current ?? sorted.find((e) => toMinutes(e.session.start) > nowMinutes);
  const after = entry ? sorted[sorted.indexOf(entry) + 1] : undefined;
  return { sorted, isCurrent, current, entry, after };
}

/** "En 25 min" / "En 4 h" hasta que empiece una sesión. */
function untilLabel(minutes: number): string {
  return minutes < 60 ? `En ${minutes} min` : `En ${Math.round(minutes / 60)} h`;
}

/** Lista de las clases de hoy. */
export function TodayCard({ todaySessions, nowMinutes, className }: TodayProps & { className?: string }) {
  const { sorted, isCurrent } = plan(todaySessions, nowMinutes);

  return (
    <SectionCard title="Hoy" action={{ href: "/alumno/horario", label: "Horario completo" }} className={className}>
      {sorted.length === 0 ? (
        <EmptyNote icon={CalendarDays} title="Sin clases hoy" description="Aprovecha para adelantar tus entregas." />
      ) : (
        <ul className="st-stagger pb-1.5">
          {sorted.map((e) => {
            const now = isCurrent(e);
            const ended = toMinutes(e.session.end) <= nowMinutes;
            return (
              <li key={`${e.group.id}-${e.session.start}`} className="relative border-t border-border">
                <Link
                  href={`/alumno/clases/${e.group.id}`}
                  className={cn(
                    "flex items-center gap-3.5 px-5 py-3 transition-colors hover:bg-foreground/[0.03] active:bg-foreground/[0.06]",
                    now && "bg-highlight/12 hover:bg-highlight/18",
                    // Deja libre el botón del mapa, que no puede ir dentro de este enlace
                    placeFromRoom(e.session.room) && "pr-14",
                  )}
                >
                  {/* Hora de inicio en negritas y de fin debajo, en columna fija */}
                  <span className="w-[58px] shrink-0 text-[13px] font-semibold tabular-nums">
                    {e.session.start}
                    <span className="block font-normal text-muted-foreground">{e.session.end}</span>
                  </span>
                  <span aria-hidden className={cn("w-[3px] self-stretch rounded-full", now ? "bg-highlight" : CLASS_COLORS[e.group.lms.color].cover, ended && "opacity-40")} />
                  <span className={cn("min-w-0 flex-1", ended && "opacity-60")}>
                    <span className="block truncate text-[15px] font-semibold">{e.course.name}</span>
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {e.session.room} · {e.group.professorName}
                    </span>
                  </span>
                  {now ? (
                    <Chip tone="gold">Ahora</Chip>
                  ) : ended ? (
                    <span className="text-[13px] text-muted-foreground">Terminó</span>
                  ) : (
                    <span className="text-[13px] text-muted-foreground tabular-nums">{untilLabel(toMinutes(e.session.start) - nowMinutes)}</span>
                  )}
                </Link>
                <RoomMapLink
                  room={e.session.room}
                  className="absolute top-1/2 right-3 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/10"
                >
                  <MapPin className="size-4" aria-hidden />
                </RoomMapLink>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

/** Tarjeta marino de móvil con la clase en curso o la siguiente; `null` si ya no hay. */
export function NowCard({ todaySessions, nowMinutes, className }: TodayProps & { className?: string }) {
  const { current, entry, after } = plan(todaySessions, nowMinutes);
  if (!entry) return null;
  // Avance de la sesión en curso (0–100)
  const progress = current
    ? ((nowMinutes - toMinutes(current.session.start)) / (toMinutes(current.session.end) - toMinutes(current.session.start))) * 100
    : 0;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Link
        href={`/alumno/clases/${entry.group.id}`}
        className="st-press-lg flex flex-col gap-2.5 rounded-2xl bg-[#0b1e3f] p-4 text-white shadow-[0_12px_32px_-16px_rgb(11_30_63/60%)]"
      >
        <span className="flex items-center justify-between text-xs">
          <span className="font-semibold tracking-[0.04em] text-[#e3b23c]">{current ? "AHORA" : "SIGUIENTE"}</span>
          <span className="text-[#c3cde0] tabular-nums">
            {entry.session.start} – {entry.session.end}
          </span>
        </span>
        <span className="text-[19px] leading-tight font-semibold tracking-[-0.01em]">{entry.course.name}</span>
        <span className="text-[13px] text-[#c3cde0]">{entry.session.room}</span>
        {current && <ProgressBar value={progress} label="Avance de la clase" className="h-1 bg-white/18" barClassName="bg-[#e3b23c]" />}
        {after && (
          <span className="text-[13px] text-[#c3cde0]">
            Después: {after.course.name} · {after.session.start}
          </span>
        )}
      </Link>
      {/* Va fuera de la tarjeta porque un enlace no puede contener otro */}
      <RoomMapLink room={entry.session.room} className="flex min-h-10 items-center justify-center gap-1.5 text-[13px] font-medium text-primary">
        <MapPin className="size-4" aria-hidden />
        Cómo llegar
      </RoomMapLink>
    </div>
  );
}
