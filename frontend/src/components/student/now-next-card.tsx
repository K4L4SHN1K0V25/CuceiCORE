/**
 * Bloque principal del inicio del alumno: responde de un vistazo "¿qué clase
 * tengo ahora o después?" y "¿qué es lo más urgente?".
 *
 *  - Izquierda: clase en curso o la siguiente de hoy, con la franja del color
 *    de la materia. Si ya no hay más clases hoy, un mensaje breve.
 *  - Derecha: la actividad accionable más urgente (faltantes primero).
 *
 * Una sola tarjeta dividida por una línea (no dos cajas de colores): la
 * jerarquía la da la tipografía, no la decoración.
 *
 * Server Component: la hora se calcula en la zona de Guadalajara al pedir la
 * página, así que "en 25 min" se actualiza al recargar o navegar.
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { TaskStatusBadge } from "@/components/shared/status-badges";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CLASS_COLORS } from "@/config/class-colors";
import { toMinutes } from "@/lib/academic";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { StudentTaskView } from "@/services/student";
import type { ScheduleEntry } from "@/types/academic";

interface NowNextCardProps {
  /** Sesiones de hoy (de cualquier orden). */
  todaySessions: ScheduleEntry[];
  /** Minutos transcurridos del día en la zona institucional. */
  nowMinutes: number;
  /** Actividad más urgente, si hay alguna por entregar. */
  urgent?: StudentTaskView;
  now: Date;
}

export function NowNextCard({ todaySessions, nowMinutes, urgent, now }: NowNextCardProps) {
  const sorted = [...todaySessions].sort((a, b) => toMinutes(a.session.start) - toMinutes(b.session.start));
  // En curso: ya empezó y no ha terminado. Si no hay, la primera que aún no empieza.
  const current = sorted.find((e) => toMinutes(e.session.start) <= nowMinutes && nowMinutes < toMinutes(e.session.end));
  const entry = current ?? sorted.find((e) => toMinutes(e.session.start) > nowMinutes);
  const minutesUntil = entry && !current ? toMinutes(entry.session.start) - nowMinutes : 0;

  return (
    <Card className="mb-3 gap-0 py-0 sm:mb-4 md:grid md:grid-cols-5">
      {/* --- Clase ahora / siguiente --- */}
      <div className="border-b p-5 md:col-span-3 md:border-r md:border-b-0">
        {entry ? (
          <Link href={`/alumno/clases/${entry.group.id}`} className={cn("group block border-l-4 pl-4", CLASS_COLORS[entry.group.lms.color].border)}>
            <p className="text-sm text-muted-foreground">
              {current ? (
                // "En curso" lleva el acento dorado: es lo único que pide atención inmediata
                <span className="font-medium text-foreground">
                  <span className="mr-1.5 inline-block size-2 rounded-full bg-highlight align-middle" aria-hidden />
                  En curso
                </span>
              ) : (
                <>Siguiente clase · {minutesUntil < 60 ? `en ${minutesUntil} min` : `a las ${entry.session.start}`}</>
              )}
            </p>
            <p className="mt-1 font-heading text-2xl leading-tight font-semibold tracking-tight group-hover:underline sm:text-3xl">
              {entry.course.name}
            </p>
            <p className="mt-2 text-sm text-muted-foreground tabular-nums">
              {entry.session.start}–{entry.session.end} · {entry.session.room}
            </p>
          </Link>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">Hoy</p>
            <p className="mt-1 font-heading text-2xl font-semibold tracking-tight">Ya no tienes más clases</p>
            <Link href="/alumno/horario" className="tap-target mt-2 inline-flex items-center gap-1 text-sm text-primary underline-offset-4 hover:underline">
              Ver el horario de la semana <ArrowRight className="size-4" aria-hidden />
            </Link>
          </>
        )}
      </div>

      {/* --- Lo más urgente --- */}
      <div className="flex flex-col justify-between gap-4 p-5 md:col-span-2">
        {urgent ? (
          <>
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">Lo más urgente</p>
                <TaskStatusBadge status={urgent.status} />
              </div>
              <p className="mt-1 line-clamp-2 font-heading text-lg leading-snug font-semibold">{urgent.task.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {/* "venció hace 3 días" / "vence mañana" según la fecha ya haya pasado */}
                {urgent.course.name} · {new Date(urgent.task.dueAt) < now ? "venció" : "vence"} {formatRelative(urgent.task.dueAt, now)}
              </p>
            </div>
            <Link href={`/alumno/clases/${urgent.group.id}/tareas/${urgent.task.id}`} className={cn(buttonVariants({ size: "sm" }), "w-fit")}>
              {urgent.task.mode === "presencial" ? "Ver actividad" : "Ir a entregar"}
            </Link>
          </>
        ) : (
          <div>
            <p className="text-sm text-muted-foreground">Lo más urgente</p>
            <p className="mt-1 font-heading text-lg font-semibold">Nada pendiente</p>
            <p className="mt-1 text-sm text-muted-foreground">Estás al día con tus entregas.</p>
          </div>
        )}
      </div>
    </Card>
  );
}
