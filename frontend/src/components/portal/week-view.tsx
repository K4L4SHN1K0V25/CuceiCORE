/**
 * Semana de clases de un portal (estilo Calendario de Apple).
 *
 *  - sm+: superficie blanca con un riel de horas y una columna por día; cada
 *    sesión es un bloque redondeado con el tinte y la franja de su materia.
 *    El día de hoy lleva su encabezado en una pastilla dorada.
 *  - Móvil: agenda por día en listas agrupadas (hora, franja, materia, aula).
 * Los bloques entran escalonados. Lo usan el horario del alumno y del
 * profesor (`linkBase` = ruta de sus clases) y la vista previa de "Armar
 * horario" (`linkBase = null` → bloques sin enlace).
 */
import Link from "next/link";

import { CLASS_COLORS } from "@/config/class-colors";
import { toMinutes } from "@/lib/academic";
import { WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ScheduleEntry } from "@/types/academic";

/** Alto en píxeles de una hora en la cuadrícula. */
const HOUR_PX = 56;

interface WeekViewProps {
  entries: ScheduleEntry[];
  /** Día actual (0-6); -1 si no se debe resaltar ninguno. */
  today: number;
  /** Ruta base de cada bloque (`${linkBase}/[NRC]`); `null` = sin enlace. */
  linkBase?: string | null;
}

/** Enlace a la clase o bloque simple. */
function Cell({ href, className, style, children }: { href: string | null; className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return href === null ? (
    <div className={className} style={style}>
      {children}
    </div>
  ) : (
    <Link href={href} className={className} style={style}>
      {children}
    </Link>
  );
}

export function WeekView({ entries, today, linkBase = "/alumno/clases" }: WeekViewProps) {
  if (entries.length === 0) return null;
  // Rango visible: de la hora en punto de la primera sesión a la hora en punto tras la última
  const dayStart = Math.floor(Math.min(...entries.map((e) => toMinutes(e.session.start))) / 60) * 60;
  const dayEnd = Math.ceil(Math.max(...entries.map((e) => toMinutes(e.session.end))) / 60) * 60;
  const hours = Array.from({ length: (dayEnd - dayStart) / 60 }, (_, i) => dayStart / 60 + i);
  // Lunes a viernes; el sábado solo si hay alguna sesión ese día
  const days = entries.some((e) => e.session.day === 6) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
  const href = (e: ScheduleEntry) => (linkBase === null ? null : `${linkBase}/${e.group.id}`);
  const byDay = (day: number) => entries.filter((e) => e.session.day === day).sort((a, b) => toMinutes(a.session.start) - toMinutes(b.session.start));

  return (
    <>
      {/* ---------- Móvil: agenda por día ---------- */}
      <div className="flex flex-col gap-5 sm:hidden">
        {days
          .filter((day) => byDay(day).length > 0)
          .map((day) => (
            <section key={day} aria-label={WEEKDAY_NAMES[day]}>
              <h3 className={cn("mb-2 px-1 text-xs font-semibold tracking-[0.04em] uppercase", day === today ? "text-primary" : "text-muted-foreground")}>
                {WEEKDAY_NAMES[day]}
                {day === today && " · hoy"}
              </h3>
              <ul className="st-surface st-stagger overflow-hidden">
                {byDay(day).map((e) => (
                  <li key={`${e.group.id}-${day}`} className="border-t border-border first:border-t-0">
                    <Cell href={href(e)} className="flex items-center gap-3 px-4 py-3 active:bg-foreground/[0.06]">
                      <span className="w-12 shrink-0 text-[13px] font-semibold tabular-nums">
                        {e.session.start}
                        <span className="block font-normal text-muted-foreground">{e.session.end}</span>
                      </span>
                      <span aria-hidden className={cn("w-[3px] self-stretch rounded-full", CLASS_COLORS[e.group.lms.color].cover)} />
                      <span className="min-w-0">
                        <span className="block text-[15px] font-semibold">{e.course.name}</span>
                        <span className="block text-[13px] text-muted-foreground">{e.session.room}</span>
                      </span>
                    </Cell>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>

      {/* ---------- sm+: cuadrícula semanal ---------- */}
      <div className="st-surface hidden overflow-x-auto sm:block">
        <div className="min-w-[44rem]">
          {/* Encabezados de los días */}
          <div className="grid border-b border-border" style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` }}>
            <span />
            {days.map((day) => (
              <span key={day} className="flex justify-center py-3">
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-[13px] font-semibold",
                    day === today ? "bg-highlight text-highlight-foreground" : "text-muted-foreground",
                  )}
                >
                  {WEEKDAY_NAMES[day]}
                </span>
              </span>
            ))}
          </div>
          {/* Riel de horas + columnas con los bloques posicionados por minuto */}
          <div className="grid" style={{ gridTemplateColumns: `3.5rem repeat(${days.length}, minmax(0, 1fr))` }}>
            <div className="relative" style={{ height: hours.length * HOUR_PX }}>
              {hours.map((h, i) => (
                <span key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-muted-foreground tabular-nums" style={{ top: i * HOUR_PX + (i === 0 ? 8 : 0) }}>
                  {String(h).padStart(2, "0")}:00
                </span>
              ))}
            </div>
            {days.map((day) => (
              <div
                key={day}
                className={cn("st-stagger relative border-l border-border", day === today && "bg-highlight/[0.06]")}
                style={{
                  height: hours.length * HOUR_PX,
                  // Líneas finas de cada hora dibujadas con un degradado repetido
                  backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_PX - 1}px, var(--border) ${HOUR_PX - 1}px, var(--border) ${HOUR_PX}px)`,
                }}
              >
                {byDay(day).map((e) => {
                  const top = ((toMinutes(e.session.start) - dayStart) / 60) * HOUR_PX;
                  const height = ((toMinutes(e.session.end) - toMinutes(e.session.start)) / 60) * HOUR_PX;
                  const colors = CLASS_COLORS[e.group.lms.color];
                  return (
                    <Cell
                      key={`${e.group.id}-${day}`}
                      href={href(e)}
                      className={cn(
                        "st-press absolute inset-x-1 flex flex-col overflow-hidden rounded-[10px] border-l-[3px] px-2.5 py-1.5 text-left",
                        colors.tint,
                        colors.border,
                      )}
                      style={{ top: top + 2, height: height - 4 }}
                    >
                      <span className="line-clamp-2 text-[12.5px] leading-tight font-semibold">{e.course.name}</span>
                      <span className="mt-auto text-[11px] text-muted-foreground tabular-nums">
                        {e.session.start}–{e.session.end}
                      </span>
                      <span className="truncate text-[11px] text-muted-foreground">{e.session.room}</span>
                    </Cell>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
