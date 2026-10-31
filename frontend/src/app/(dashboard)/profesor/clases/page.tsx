/**
 * "Mis clases" del profesor ("/profesor/clases"): los grupos del calendario
 * en curso que ya tienen tablón, como tarjetas (las mismas del inicio), con
 * el botón "Crear tablón" para los grupos aceptados que aún no tienen aula.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Sparkles } from "lucide-react";

import { EmptyNote, LargeTitle } from "@/components/portal/ui/primitives";
import { TeacherClassCard } from "@/components/teacher/teacher-class-card";
import { requireRole } from "@/lib/auth/dal";
import { weekdayInTimeZone } from "@/lib/format";
import { getCurrentCalendar } from "@/services/student";
import { countDistinctStudents, getTeacherClasses, getTeacherSchedule, getUpcomingTasks } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Mis clases · Profesor" };

export default async function TeacherClassesPage() {
  await requireRole("profesor");
  const [classes, calendar, schedule, upcoming] = await Promise.all([getTeacherClasses(), getCurrentCalendar(), getTeacherSchedule(), getUpcomingTasks(14)]);
  const today = weekdayInTimeZone(new Date());
  const todayAt = new Map(schedule.filter((e) => e.session.day === today).map((e) => [e.group.id, e.session.start]));
  const nextTask = new Map<string, string>();
  for (const u of upcoming) if (!nextTask.has(u.group.id)) nextTask.set(u.group.id, u.task.title);

  return (
    <div className="mx-auto max-w-[72rem]">
      <LargeTitle
        eyebrow={`Calendario ${calendar} · ${classes.length} grupos · ${countDistinctStudents(classes)} alumnos`}
        title="Mis clases"
        actions={
          <Link href="/profesor/clases/nueva" className="st-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-primary px-3.5 text-sm font-semibold text-primary-foreground">
            <Sparkles className="size-4" aria-hidden /> Crear tablón
          </Link>
        }
      />
      {classes.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={BookOpen} title="Aún no tienes clases" description="Cuando cierre el registro, crea el tablón de tus grupos aceptados desde Asignaciones." />
        </div>
      ) : (
        <div className="st-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((view) => (
            <TeacherClassCard key={view.group.id} view={view} todayAt={todayAt.get(view.group.id)} nextTask={nextTask.get(view.group.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
