/**
 * Tarjeta de un grupo del profesor (igual al mockup "Profesor · Inicio").
 *
 * Una franja corta con el color de la materia, el nombre y los datos del
 * grupo, el horario y, al pie, tres cifras: alumnos, % evaluado (o
 * calificaciones pendientes) y la siguiente actividad. Si el grupo tiene
 * clase hoy, la tarjeta lleva contorno dorado y la pastilla "Hoy 11:00".
 * Se eleva al pasar el cursor y se hunde al presionar.
 */
import Link from "next/link";

import { Chip } from "@/components/portal/ui/primitives";
import { CLASS_COLORS } from "@/config/class-colors";
import { WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TeacherClassView } from "@/services/teacher";

interface TeacherClassCardProps {
  view: TeacherClassView;
  /** Hora de la sesión de hoy ("11:00"), si el grupo tiene clase hoy. */
  todayAt?: string;
  /** Título de la siguiente actividad del grupo. */
  nextTask?: string;
}

/** "Lun y Mié · 07:00 · Módulo X Aula 12" cuando las sesiones comparten hora; si no, los días. */
function scheduleLine(sessions: TeacherClassView["group"]["sessions"]): string {
  if (sessions.length === 0) return "Sin horario";
  const days = sessions.map((s) => WEEKDAY_NAMES[s.day]!.slice(0, 3));
  const joined = days.length > 1 ? `${days.slice(0, -1).join(", ")} y ${days.at(-1)}` : days[0];
  return `${joined} · ${sessions[0]!.start} · ${sessions[0]!.room}`;
}

export function TeacherClassCard({ view, todayAt, nextTask }: TeacherClassCardProps) {
  const { group, course, studentCount, totalWeight, toReviewCount, presencialPendingCount } = view;
  const pending = toReviewCount + presencialPendingCount;

  return (
    <Link
      href={`/profesor/clases/${group.id}`}
      className={cn(
        "st-surface st-lift st-press-lg flex min-w-0 flex-col gap-3 p-[18px] outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        todayAt && "shadow-[0_0_0_2px_#e3b23c,0_1px_3px_rgb(15_27_51/5%)]",
      )}
    >
      <span className="flex items-center justify-between">
        <span aria-hidden className={cn("h-1.5 w-10 rounded-full", CLASS_COLORS[group.lms.color].cover)} />
        {todayAt && <Chip tone="gold">Hoy {todayAt}</Chip>}
      </span>
      <span>
        <span className="line-clamp-2 block text-[17px] leading-snug font-semibold tracking-[-0.01em]">{course.name}</span>
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {course.key} · {group.section} · NRC {group.id}
        </span>
      </span>
      <span className="truncate text-[13px] text-muted-foreground">{scheduleLine(group.sessions)}</span>
      {/* Pie con las cifras del grupo */}
      <span className="mt-auto flex gap-4 border-t border-border pt-3">
        <span>
          <span className="block text-xl font-bold tabular-nums">{studentCount}</span>
          <span className="text-xs text-muted-foreground">alumnos</span>
        </span>
        <span>
          <span className={cn("block text-xl font-bold tabular-nums", pending > 0 && "text-[#8a4a00] dark:text-amber-300")}>
            {pending > 0 ? pending : `${totalWeight} %`}
          </span>
          <span className="text-xs text-muted-foreground">{pending > 0 ? "por calificar" : "ponderado"}</span>
        </span>
        <span className="min-w-0">
          <span className="mt-1 block text-xs text-muted-foreground">Siguiente</span>
          <span className="block truncate text-[13px] font-semibold">{nextTask ?? "Sin pendientes"}</span>
        </span>
      </span>
    </Link>
  );
}
