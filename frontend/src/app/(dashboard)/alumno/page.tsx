/**
 * Página principal del portal del alumno ("/alumno").
 *
 * Server Component que reúne en un solo vistazo (diseño tipo "bento"):
 *  - Bloque principal: clase en curso/siguiente y la entrega más urgente.
 *  - Indicadores: promedio general, promedio del semestre, créditos y pendientes.
 *  - Próximas entregas (pendientes y faltantes).
 *  - Clases de hoy según el horario.
 *  - Trámites recientes.
 * Los datos se leen de la capa de servicios con el código del usuario en sesión.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, CalendarDays, FileText } from "lucide-react";

import { WelcomeHero } from "@/components/brand/welcome-hero";
import { NoticeBoard } from "@/components/shared/notice-board";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { RequestStatusBadge } from "@/components/shared/status-badges";
import { NowNextCard } from "@/components/student/now-next-card";
import { TaskListItem } from "@/components/student/task-list-item";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CLASS_COLORS } from "@/config/class-colors";
import { REQUEST_TYPES } from "@/config/request-types";
import { getNotices } from "@/config/notices";
import { isActionable } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { formatDate, formatGrade, formatLongDate, minutesInTimeZone, weekdayInTimeZone } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  getKardexView,
  getSchedule,
  getStudentClasses,
  getStudentProfile,
  getStudentRequests,
  getStudentTasks,
  semesterAverage,
} from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Inicio · Alumno" };

/** Número máximo de entregas que se listan en el inicio. */
const UPCOMING_LIMIT = 5;

/** Construye el dashboard con los datos del alumno autenticado. */
export default async function AlumnoDashboardPage() {
  const user = await requireRole("alumno");
  const now = new Date();

  const profile = await getStudentProfile();
  const kardex = await getKardexView();
  const classes = await getStudentClasses();
  const tasks = await getStudentTasks();
  const requests = (await getStudentRequests()).slice(0, 3);

  // Las faltantes (vencidas) se muestran primero; luego las pendientes por fecha.
  const actionable = tasks.filter((t) => isActionable(t.status));
  const upcoming = [...actionable.filter((t) => t.status === "faltante"), ...actionable.filter((t) => t.status === "pendiente")];

  // Sesiones de hoy (según el día en la zona horaria de Guadalajara).
  const today = weekdayInTimeZone(now);
  const todaySessions = (await getSchedule()).filter((e) => e.session.day === today);

  const creditsPct = (kardex.approvedCredits / kardex.requiredCredits) * 100;
  // Solo el nombre de pila para el saludo.
  const firstName = user.name.split(" ")[0];

  return (
    <>
      {/* Bienvenida de marca (banda azul marino con el león) */}
      <WelcomeHero
        title={`Hola, ${firstName}`}
        description={`${formatLongDate(now)} · ${profile?.career ?? ""} · ${profile?.currentSemester ?? "—"}.º semestre`}
      />

      {/* --- Bloque principal: ahora/siguiente + lo más urgente --- */}
      <NowNextCard todaySessions={todaySessions} nowMinutes={minutesInTimeZone(now)} urgent={upcoming[0]} now={now} />

      {/* Avisos de la UdeG para este portal (calendario, trámites, materias) */}
      <NoticeBoard notices={getNotices("alumno", now, 4)} now={now} className="mb-6" />

      {/* --- Indicadores --- */}
      <div className="stagger mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Promedio general" value={formatGrade(kardex.generalAverage)} hint="Todas las materias del kardex" />
        <StatCard
          label="Promedio del semestre"
          value={formatGrade(semesterAverage(classes))}
          hint="Sobre las actividades ya calificadas"
        />
        <StatCard
          label="Créditos"
          value={`${kardex.approvedCredits}/${kardex.requiredCredits}`}
          hint={`${creditsPct.toFixed(0)} % del plan de estudios`}
        >
          <Progress value={creditsPct} aria-label="Avance de créditos" />
        </StatCard>
        <StatCard
          label="Por entregar"
          value={String(actionable.length)}
          hint={`${actionable.filter((t) => t.status === "faltante").length} con fecha vencida`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* --- Próximas entregas --- */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Próximas entregas</CardTitle>
            <CardAction>
              <Link href="/alumno/pendientes" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Ver todo <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="px-1">
            {upcoming.length === 0 ? (
              <EmptyState icon={BookOpenCheck} title="¡Estás al día!" description="No tienes actividades pendientes." />
            ) : (
              upcoming.slice(0, UPCOMING_LIMIT).map((view) => <TaskListItem key={view.task.id} view={view} now={now} showCourse />)
            )}
          </CardContent>
        </Card>

        {/* --- Clases de hoy --- */}
        <Card>
          <CardHeader>
            <CardTitle>Clases de hoy</CardTitle>
            <CardAction>
              <Link href="/alumno/horario" className={buttonVariants({ variant: "ghost", size: "sm" })}>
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
                  href={`/alumno/clases/${group.id}`}
                  className="flex gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/60"
                >
                  {/* Barra vertical con el color de la clase */}
                  <span className={cn("w-1 shrink-0 rounded-full", CLASS_COLORS[group.lms.color].cover)} aria-hidden />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{course.name}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {session.start} – {session.end} · {session.room}
                    </p>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        {/* --- Trámites recientes --- */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Trámites recientes</CardTitle>
            <CardAction>
              <Link href="/alumno/tramites" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Ir a trámites <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            {requests.length === 0 ? (
              <EmptyState icon={FileText} title="No has solicitado trámites" />
            ) : (
              <ul className="divide-y">
                {requests.map((r) => (
                  <li key={r.id}>
                    <Link href={`/alumno/tramites/${r.id}`} className="flex items-center justify-between gap-3 py-3 hover:underline">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{REQUEST_TYPES[r.details.type].title}</span>
                        <span className="text-xs text-muted-foreground">
                          {r.id} · {formatDate(r.createdAt)}
                        </span>
                      </span>
                      <RequestStatusBadge status={r.status} />
                    </Link>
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
