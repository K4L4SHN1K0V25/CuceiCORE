/**
 * Página principal del portal del profesor ("/profesor").
 *
 * Server Component que reúne en un solo vistazo:
 *  - Indicadores: grupos, alumnos, entregas por revisar y calificaciones
 *    presenciales por asentar.
 *  - Entregas por revisar (las que llevan más tiempo esperando primero).
 *  - Clases de hoy según el horario.
 *  - Tabla de los grupos del semestre con su promedio y pendientes.
 *  - Actividades que vencen en los próximos días, con el avance de entregas.
 * Los datos se leen de `services/teacher.ts` con el código del usuario en sesión.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, CalendarClock, CalendarDays, FileCheck2 } from "lucide-react";

import { WelcomeHero } from "@/components/brand/welcome-hero";
import { NoticeBoard } from "@/components/shared/notice-board";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CLASS_COLORS } from "@/config/class-colors";
import { getNotices } from "@/config/notices";
import { requireRole } from "@/lib/auth/dal";
import { getCurrentCalendar } from "@/services/student";
import { formatDateTime, formatGrade, formatLongDate, formatRelative, weekdayInTimeZone, WEEKDAY_NAMES } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  countDistinctStudents,
  getReviewQueue,
  getTeacherClasses,
  getTeacherSchedule,
  getUpcomingTasks,
} from "@/services/teacher";
import type { ClassSession } from "@/types/academic";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Inicio · Profesor" };

/** Número máximo de entregas por revisar que se listan en el inicio. */
const REVIEW_LIMIT = 6;
/** Horizonte (en días) de la lista "Próximas fechas límite". */
const UPCOMING_DAYS = 7;

/**
 * Resume las sesiones de un grupo en una línea: "Lun y Mié · 07:00–08:55".
 * Si las sesiones tienen horas distintas, se listan por separado.
 */
function sessionsSummary(sessions: ClassSession[]): string {
  const sameTime = sessions.every((s) => s.start === sessions[0].start && s.end === sessions[0].end);
  const dayName = (s: ClassSession) => WEEKDAY_NAMES[s.day].slice(0, 3);
  if (sameTime && sessions.length > 0) {
    const days = sessions.map(dayName);
    const joined = days.length > 1 ? `${days.slice(0, -1).join(", ")} y ${days.at(-1)}` : days[0];
    return `${joined} · ${sessions[0].start}–${sessions[0].end}`;
  }
  return sessions.map((s) => `${dayName(s)} ${s.start}–${s.end}`).join(" · ");
}

/** Construye el dashboard con los datos del profesor autenticado. */
export default async function ProfesorDashboardPage() {
  const user = await requireRole("profesor");
  const now = new Date();

  const classes = await getTeacherClasses();
  const reviewQueue = await getReviewQueue();
  const upcoming = await getUpcomingTasks(UPCOMING_DAYS);

  // Sesiones de hoy (según el día en la zona horaria de Guadalajara).
  const today = weekdayInTimeZone(now);
  const todaySessions = (await getTeacherSchedule()).filter((e) => e.session.day === today);

  const lateCount = reviewQueue.filter((r) => r.late).length;
  const presencialPending = classes.reduce((sum, c) => sum + c.presencialPendingCount, 0);
  const distinctCourses = new Set(classes.map((c) => c.course.key)).size;
  // Tratamiento + nombre de pila para el saludo ("Dra. María", "Mtro. Jorge").
  const shortName = user.name.split(" ").slice(0, 2).join(" ");

  return (
    <>
      {/* Bienvenida de marca (banda azul marino con el león) */}
      <WelcomeHero
        title={`Hola, ${shortName}`}
        description={`${formatLongDate(now)} · ${user.department} · Calendario ${(await getCurrentCalendar())}`}
      />

      {/* Avisos de la UdeG para este portal (calendario, trámites, materias) */}
      <NoticeBoard notices={getNotices("profesor", now, 4)} now={now} className="mb-6" />

      {/* --- Indicadores --- */}
      <div className="stagger mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          label="Grupos a cargo"
          value={String(classes.length)}
          hint={`${distinctCourses} ${distinctCourses === 1 ? "materia" : "materias distintas"}`}
        />
        <StatCard
          label="Alumnos"
          value={String(countDistinctStudents(classes))}
          hint="Sin contar repeticiones entre grupos"
        />
        <StatCard
          label="Entregas por revisar"
          value={String(reviewQueue.length)}
          hint={`${lateCount} ${lateCount === 1 ? "entregada" : "entregadas"} fuera de tiempo`}
        />
        <StatCard
          label="Presenciales por calificar"
          value={String(presencialPending)}
          hint="Calificaciones de actividades ya realizadas"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* --- Entregas por revisar --- */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Entregas por revisar</CardTitle>
            <CardAction>
              <Link href="/profesor/calificaciones" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Calificaciones <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="px-1">
            {reviewQueue.length === 0 ? (
              <EmptyState icon={FileCheck2} title="Todo revisado" description="No hay entregas esperando calificación." />
            ) : (
              <ul>
                {reviewQueue.slice(0, REVIEW_LIMIT).map(({ submission, task, group, course, studentName, late }) => (
                  <li key={`${task.id}-${submission.studentCode}`}>
                    <Link
                      href={`/profesor/clases/${group.id}/tareas/${task.id}`}
                      className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {/* Barra con el color del grupo para identificarlo de un vistazo */}
                      <span className={cn("h-9 w-1 shrink-0 rounded-full", CLASS_COLORS[group.lms.color].cover)} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{studentName}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {task.title} · {course.name}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {late && (
                          <Badge className="border-transparent bg-amber-500/15 text-amber-800 dark:text-amber-300">Tarde</Badge>
                        )}
                        <span className="text-xs text-muted-foreground" title={formatDateTime(submission.submittedAt!)}>
                          {formatRelative(submission.submittedAt!, now)}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {reviewQueue.length > REVIEW_LIMIT && (
              <p className="px-3 pt-2 text-xs text-muted-foreground">
                y {reviewQueue.length - REVIEW_LIMIT} {reviewQueue.length - REVIEW_LIMIT === 1 ? "entrega más" : "entregas más"} en tus
                grupos.
              </p>
            )}
          </CardContent>
        </Card>

        {/* --- Clases de hoy --- */}
        <Card>
          <CardHeader>
            <CardTitle>Clases de hoy</CardTitle>
            <CardAction>
              <Link href="/profesor/horario" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Horario <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {todaySessions.length === 0 ? (
              <EmptyState icon={CalendarDays} title="Sin clases hoy" />
            ) : (
              todaySessions.map(({ session, group, course }) => (
                <Link
                  key={`${group.id}-${session.day}`}
                  href={`/profesor/clases/${group.id}`}
                  className="flex gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/60"
                >
                  <span className={cn("w-1 shrink-0 rounded-full", CLASS_COLORS[group.lms.color].cover)} aria-hidden />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{course.name}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {session.start} – {session.end} · {session.room}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {group.section} · {group.studentCodes.length} alumnos
                    </p>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* --- Mis grupos --- */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Mis grupos del semestre</CardTitle>
            <CardAction>
              <Link href="/profesor/clases" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Ir a mis clases <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            {classes.length === 0 ? (
              <EmptyState icon={BookOpen} title="No tienes grupos asignados este calendario" />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Grupo</TableHead>
                      <TableHead>Horario</TableHead>
                      <TableHead className="text-right">Alumnos</TableHead>
                      <TableHead className="text-right">Actividades</TableHead>
                      <TableHead className="text-right">Promedio</TableHead>
                      <TableHead className="text-right">Pendientes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {classes.map((c) => {
                      const pending = c.toReviewCount + c.presencialPendingCount;
                      return (
                        <TableRow key={c.group.id}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <span className={cn("h-8 w-1 shrink-0 rounded-full", CLASS_COLORS[c.group.lms.color].cover)} aria-hidden />
                              <div>
                                <Link href={`/profesor/clases/${c.group.id}`} className="tap-target font-medium hover:underline">
                                  {c.course.name}
                                </Link>
                                <span className="block text-xs text-muted-foreground">
                                  {c.course.key} · {c.group.section} · NRC {c.group.id}
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap tabular-nums">{sessionsSummary(c.group.sessions)}</TableCell>
                          <TableCell className="text-right tabular-nums">{c.studentCount}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {c.taskCount}
                            {/* Suma de ponderaciones: ayuda a detectar si aún falta repartir el 100 % */}
                            <span className="block text-xs text-muted-foreground">{c.totalWeight} % ponderado</span>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">{formatGrade(c.groupAverage)}</TableCell>
                          <TableCell className="text-right">
                            {pending === 0 ? (
                              <span className="text-xs text-muted-foreground">Al día</span>
                            ) : (
                              <Badge variant="secondary" className="tabular-nums">
                                {pending} por calificar
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* --- Próximas fechas límite --- */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Próximas fechas límite</CardTitle>
            <CardAction>
              <Link href="/profesor/tareas" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Ver tareas <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title={`Nada vence en los próximos ${UPCOMING_DAYS} días`}
                description="Publica nuevas actividades desde la sección de tareas."
              />
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {upcoming.map(({ task, group, course, submittedCount, studentCount }) => (
                  <li key={task.id} className="flex flex-col gap-2 rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{task.title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {course.name} · {group.section}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0">
                        {task.mode === "presencial" ? "Presencial" : "En línea"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground" title={formatDateTime(task.dueAt)}>
                      Vence {formatRelative(task.dueAt, now)} · {task.weight} % de la calificación
                    </p>
                    {/* Las presenciales no reciben archivos: no tiene sentido medir entregas */}
                    {task.mode === "online" && (
                      <div className="flex items-center gap-2">
                        <Progress
                          value={(submittedCount / studentCount) * 100}
                          className="flex-1"
                          aria-label={`Entregas de ${task.title}`}
                        />
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {submittedCount}/{studentCount} entregas
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
