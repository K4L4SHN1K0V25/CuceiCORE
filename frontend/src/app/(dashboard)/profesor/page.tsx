/**
 * Inicio del portal del profesor ("/profesor"), igual al mockup:
 *  - Fecha y calendario como antetítulo, saludo con tratamiento y apellido
 *    ("Buenos días, Dra. Vázquez") y los botones "Asignaciones" y "Nueva tarea".
 *  - Banda dorada con lo más urgente por calificar (la entrega que lleva más
 *    tiempo esperando o las calificaciones presenciales por asentar).
 *  - "Mis grupos": tarjetas con alumnos, pendientes y la siguiente actividad;
 *    los grupos con clase hoy van con contorno dorado.
 *  - "Entregas por revisar" y "Próximas fechas límite" en listas agrupadas.
 * Los datos se leen de `services/teacher.ts` con el código del usuario en sesión.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ClipboardCheck, FileCheck2 } from "lucide-react";

import { CourseBadge, Chip, EmptyNote, ProgressBar, Row, RowList, SectionCard } from "@/components/portal/ui/primitives";
import { dueLabel } from "@/components/student/task-list-item";
import { TeacherClassCard } from "@/components/teacher/teacher-class-card";
import { requireRole } from "@/lib/auth/dal";
import { formatLongDate, formatRelative, minutesInTimeZone, weekdayInTimeZone } from "@/lib/format";
import { countDistinctStudents, getReviewQueue, getTeacherClasses, getTeacherSchedule, getUpcomingTasks } from "@/services/teacher";
import { getCurrentCalendar } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Inicio · Profesor" };

/** Elementos por lista y horizonte de "Próximas fechas límite" (días). */
const REVIEW_LIMIT = 6;
const UPCOMING_DAYS = 7;

/** Saludo según la hora en Guadalajara. */
function greeting(minutes: number): string {
  if (minutes < 12 * 60) return "Buenos días";
  if (minutes < 19 * 60) return "Buenas tardes";
  return "Buenas noches";
}

/** Tratamiento + primer apellido ("Dra. María Elena Vázquez Ruiz" → "Dra. Vázquez"). */
function formalName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  const hasTitle = /\.$/.test(words[0] ?? "");
  return hasTitle && words.length >= 3 ? `${words[0]} ${words[words.length - 2]}` : words.slice(0, 2).join(" ");
}

/** Botón píldora del encabezado (36px, radio 10px, como en el mockup). */
const HEAD_BUTTON = "st-press inline-flex h-9 items-center rounded-[10px] px-3.5 text-sm font-semibold";

export default async function ProfesorDashboardPage() {
  const user = await requireRole("profesor");
  const now = new Date();
  const [classes, reviewQueue, upcoming, schedule, calendar] = await Promise.all([
    getTeacherClasses(),
    getReviewQueue(),
    getUpcomingTasks(UPCOMING_DAYS),
    getTeacherSchedule(),
    getCurrentCalendar(),
  ]);
  const today = weekdayInTimeZone(now);
  // Hora de la sesión de hoy por grupo y siguiente actividad por grupo
  const todayAt = new Map(schedule.filter((e) => e.session.day === today).map((e) => [e.group.id, e.session.start]));
  const nextTask = new Map<string, string>();
  for (const u of upcoming) if (!nextTask.has(u.group.id)) nextTask.set(u.group.id, u.task.title);
  const presencialPending = classes.reduce((sum, c) => sum + c.presencialPendingCount, 0);
  const oldest = reviewQueue[0];

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-[22px]">
      {/* --- Encabezado --- */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[13px] text-muted-foreground first-letter:uppercase">
            {formatLongDate(now)} · {calendar}
          </p>
          <h1 className="text-[30px] leading-[1.1] font-bold tracking-[-0.024em] sm:text-[34px]">
            {greeting(minutesInTimeZone(now))}, {formalName(user.name)}
          </h1>
        </div>
        <div className="flex gap-2">
          <Link href="/profesor/asignaciones" className={`${HEAD_BUTTON} bg-primary/10 text-primary hover:bg-primary/15`}>
            Asignaciones
          </Link>
          <Link href="/profesor/tareas/nueva" className={`${HEAD_BUTTON} bg-primary text-primary-foreground`}>
            Nueva tarea
          </Link>
        </div>
      </header>

      {/* --- Lo más urgente por calificar (banda dorada) --- */}
      {(oldest || presencialPending > 0) && (
        <section className="st-rise flex flex-wrap items-center gap-4 rounded-2xl bg-[#e3b23c]/14 px-[18px] py-4 shadow-[0_0_0_0.5px_rgb(138_74_0/18%)]">
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#e3b23c] text-[#2b1f04]">
            <ClipboardCheck className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            {oldest ? (
              <>
                <p className="text-[15px] font-semibold">
                  {oldest.task.title} de {oldest.course.name} espera calificación
                </p>
                <p className="text-[13px] text-[#4a3606] dark:text-amber-200/80">
                  {reviewQueue.length} {reviewQueue.length === 1 ? "entrega" : "entregas"} por revisar · la más antigua llegó {formatRelative(oldest.submission.submittedAt ?? oldest.task.dueAt, now)}
                </p>
              </>
            ) : (
              <>
                <p className="text-[15px] font-semibold">Tienes calificaciones presenciales por asentar</p>
                <p className="text-[13px] text-[#4a3606] dark:text-amber-200/80">{presencialPending} pares alumno-actividad sin calificación</p>
              </>
            )}
          </div>
          <Link
            href={oldest ? `/profesor/clases/${oldest.group.id}/tareas/${oldest.task.id}` : "/profesor/calificaciones"}
            className="st-press inline-flex h-[34px] items-center rounded-[9px] bg-[var(--st-ink)] px-3.5 text-sm font-semibold text-background"
          >
            Calificar
          </Link>
        </section>
      )}

      {/* --- Mis grupos --- */}
      <div className="flex items-baseline justify-between">
        <h2 className="text-[19px] font-semibold tracking-[-0.012em]">Mis grupos</h2>
        <span className="text-[13px] text-muted-foreground">
          {classes.length} grupos · {countDistinctStudents(classes)} alumnos
        </span>
      </div>
      {classes.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={ClipboardCheck} title="Aún no tienes clases" description="Crea tu primera clase para publicar actividades y avisos." />
        </div>
      ) : (
        <div className="st-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((view) => (
            <TeacherClassCard key={view.group.id} view={view} todayAt={todayAt.get(view.group.id)} nextTask={nextTask.get(view.group.id)} />
          ))}
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-2">
        {/* --- Entregas por revisar --- */}
        <SectionCard title="Entregas por revisar" action={{ href: "/profesor/tareas", label: "Tareas" }} bodyClassName="pb-1.5">
          {reviewQueue.length === 0 ? (
            <EmptyNote icon={FileCheck2} title="Todo revisado" description="No hay entregas esperando calificación." />
          ) : (
            <RowList className="border-t border-border">
              {reviewQueue.slice(0, REVIEW_LIMIT).map((r) => (
                <Row
                  key={`${r.task.id}-${r.studentName}`}
                  href={`/profesor/clases/${r.group.id}/tareas/${r.task.id}`}
                  leading={<CourseBadge name={r.course.name} color={r.group.lms.color} />}
                  title={<span className="block truncate">{r.task.title}</span>}
                  subtitle={<span className="block truncate">{r.studentName} · {r.course.name}</span>}
                  trailing={r.late ? <Chip tone="amber">Con retraso</Chip> : <span className="text-xs text-muted-foreground">{formatRelative(r.submission.submittedAt ?? r.task.dueAt, now)}</span>}
                />
              ))}
            </RowList>
          )}
        </SectionCard>

        {/* --- Próximas fechas límite --- */}
        <SectionCard title="Próximas fechas límite" bodyClassName="pb-1.5">
          {upcoming.length === 0 ? (
            <EmptyNote icon={CalendarClock} title="Sin fechas esta semana" />
          ) : (
            <RowList className="border-t border-border">
              {upcoming.map((u) => (
                <li key={`${u.group.id}-${u.task.id}`}>
                  <Link href={`/profesor/clases/${u.group.id}/tareas/${u.task.id}`} className="flex flex-col gap-1.5 px-5 py-3 transition-colors hover:bg-foreground/[0.03]">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-semibold">{u.task.title}</span>
                      <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">{dueLabel(u.task.dueAt, now)}</span>
                    </span>
                    <span className="text-[13px] text-muted-foreground">
                      {u.course.name} · {u.group.section}
                      {u.task.mode === "online" ? ` · ${u.submittedCount}/${u.studentCount} entregas` : " · presencial"}
                    </span>
                    {/* Avance de entregas: barra que crece */}
                    {u.task.mode === "online" && <ProgressBar value={(u.submittedCount / Math.max(1, u.studentCount)) * 100} label={`Entregas de ${u.task.title}`} className="h-1" />}
                  </Link>
                </li>
              ))}
            </RowList>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
