/**
 * Cuadrícula semanal del horario (estilo agenda).
 *
 * Usa CSS Grid: la primera columna son las horas y las siguientes, los días
 * (lunes a viernes, más el sábado si hay clases ese día). Cada fila
 * representa 30 minutos. Cada sesión se coloca con `gridRow` calculado a
 * partir de su hora de inicio y fin, por eso ocupa exactamente su duración.
 *
 * Lo comparten el portal del alumno y el del profesor: `basePath` indica a
 * qué ruta enlaza cada bloque de clase.
 */
import Link from "next/link";

import { CLASS_COLORS } from "@/config/class-colors";
import { toMinutes } from "@/lib/academic";
import { WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ScheduleEntry } from "@/types/academic";

/** Minutos que representa cada fila de la cuadrícula. */
const SLOT_MINUTES = 30;

interface ScheduleGridProps {
  entries: ScheduleEntry[];
  /** Día actual (0-6); resalta su columna. */
  today: number;
  /** Ruta base de las clases; cada bloque enlaza a `${basePath}/[NRC]`. */
  basePath?: string;
}

/** Horario semanal con un bloque de color por sesión. */
export function ScheduleGrid({ entries, today, basePath = "/alumno/clases" }: ScheduleGridProps) {
  if (entries.length === 0) return null;

  // Rango visible: desde la hora en punto de la primera clase hasta la hora
  // en punto posterior a la última.
  const dayStart = Math.floor(Math.min(...entries.map((e) => toMinutes(e.session.start))) / 60) * 60;
  const dayEnd = Math.ceil(Math.max(...entries.map((e) => toMinutes(e.session.end))) / 60) * 60;
  const slots = (dayEnd - dayStart) / SLOT_MINUTES;
  const hours = Array.from({ length: (dayEnd - dayStart) / 60 }, (_, i) => dayStart / 60 + i);

  // Lunes a viernes; se agrega el sábado solo si hay alguna sesión ese día.
  const days = entries.some((e) => e.session.day === 6) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];

  return (
    // Scroll horizontal en pantallas estrechas; la cuadrícula conserva un ancho mínimo legible.
    <div className="overflow-x-auto rounded-xl border">
      <div
        className="grid min-w-[720px]"
        style={{
          // Columna de horas angosta + una columna flexible por día.
          gridTemplateColumns: `4rem repeat(${days.length}, minmax(0, 1fr))`,
          // Fila de encabezado + una fila de 1.75rem por cada intervalo de 30 min.
          gridTemplateRows: `2.5rem repeat(${slots}, 1.75rem)`,
        }}
      >
        {/* Encabezados de los días */}
        <div className="border-b bg-muted/40" />
        {days.map((day) => (
          <div
            key={day}
            className={cn(
              "flex items-center justify-center border-b border-l bg-muted/40 text-sm font-medium",
              day === today && "bg-primary/10 text-primary",
            )}
          >
            {WEEKDAY_NAMES[day]}
          </div>
        ))}

        {/* Etiquetas de hora: cada una abarca dos filas (60 min) */}
        {hours.map((h, i) => (
          <div
            key={h}
            className="border-b pr-2 pt-1 text-right text-xs text-muted-foreground tabular-nums"
            style={{ gridColumn: 1, gridRow: `${2 + i * 2} / span 2` }}
          >
            {String(h).padStart(2, "0")}:00
          </div>
        ))}

        {/* Líneas de fondo de cada hora y día */}
        {days.map((day, col) =>
          hours.map((h, i) => (
            <div
              key={`${day}-${h}`}
              className={cn("border-b border-l", day === today && "bg-primary/[0.03]")}
              style={{ gridColumn: col + 2, gridRow: `${2 + i * 2} / span 2` }}
            />
          )),
        )}

        {/* Bloques de clase */}
        {entries.map(({ session, group, course }) => {
          const col = days.indexOf(session.day) + 2;
          const rowStart = 2 + (toMinutes(session.start) - dayStart) / SLOT_MINUTES;
          const span = Math.ceil((toMinutes(session.end) - toMinutes(session.start)) / SLOT_MINUTES);
          return (
            <Link
              key={`${group.id}-${session.day}`}
              href={`${basePath}/${group.id}`}
              className={cn(
                "m-0.5 flex flex-col overflow-hidden rounded-md p-2 text-white shadow-sm transition-opacity hover:opacity-90",
                CLASS_COLORS[group.lms.color].cover,
              )}
              style={{ gridColumn: col, gridRow: `${rowStart} / span ${span}` }}
            >
              <span className="line-clamp-2 text-xs leading-tight font-semibold">{course.name}</span>
              <span className="mt-auto text-[0.7rem] text-white/85 tabular-nums">
                {session.start}–{session.end}
              </span>
              <span className="truncate text-[0.7rem] text-white/85">{session.room}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
