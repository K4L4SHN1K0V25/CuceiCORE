/**
 * "Horario" del profesor ("/profesor/horario"): la semana en vista de
 * calendario (hoy en dorado; cada bloque lleva a su aula) y, debajo, los
 * grupos a cargo como lista agrupada con sesiones y número de alumnos. El
 * antetítulo suma las horas frente a grupo por semana.
 */
import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";

import { CourseBadge, EmptyNote, LargeTitle, Row, RowList, SectionCard } from "@/components/portal/ui/primitives";
import { WeekView } from "@/components/portal/week-view";
import { toMinutes } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { weekdayInTimeZone, WEEKDAY_NAMES } from "@/lib/format";
import { getCurrentCalendar } from "@/services/student";
import { getTeacherClasses, getTeacherSchedule } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Horario · Profesor" };

export default async function TeacherSchedulePage() {
  await requireRole("profesor");
  const [entries, classes, calendar] = await Promise.all([getTeacherSchedule(), getTeacherClasses(), getCurrentCalendar()]);
  // Horas frente a grupo por semana: suma de la duración de todas las sesiones
  const weeklyHours = entries.reduce((sum, e) => sum + (toMinutes(e.session.end) - toMinutes(e.session.start)), 0) / 60;

  return (
    <div className="mx-auto max-w-[72rem]">
      <LargeTitle eyebrow={`Calendario ${calendar} · ${classes.length} grupos · ${Math.round(weeklyHours)} horas frente a grupo por semana`} title="Horario" />
      {entries.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={CalendarDays} title="Sin grupos asignados" />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <WeekView entries={entries} today={weekdayInTimeZone(new Date())} linkBase="/profesor/clases" />
          <SectionCard title="Grupos a cargo" bodyClassName="pb-1.5">
            <RowList className="border-t border-border">
              {classes.map(({ group, course, studentCount }) => (
                <Row
                  key={group.id}
                  href={`/profesor/clases/${group.id}`}
                  leading={<CourseBadge name={course.name} color={group.lms.color} />}
                  title={course.name}
                  subtitle={
                    <>
                      {course.key} · {group.section} · NRC {group.id}
                      {/* Una línea por sesión: "Lun 07:00–08:55 · Módulo X · Aula 12" */}
                      {group.sessions.map((s) => (
                        <span key={s.day} className="block tabular-nums">
                          <span className="text-foreground/80">{WEEKDAY_NAMES[s.day]!.slice(0, 3)}</span> {s.start}–{s.end} · {s.room}
                        </span>
                      ))}
                    </>
                  }
                  trailing={
                    <span className="text-right text-[13px] text-muted-foreground">
                      <span className="block text-[17px] font-semibold text-foreground tabular-nums">{studentCount}</span>alumnos
                    </span>
                  }
                />
              ))}
            </RowList>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
