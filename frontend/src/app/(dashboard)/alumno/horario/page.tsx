/**
 * "Horario" ("/alumno/horario"): la semana en vista de calendario (hoy en
 * dorado) y, debajo, las materias inscritas como lista agrupada con su
 * insignia de color, profesor, NRC, sesiones y créditos.
 */
import type { Metadata } from "next";
import { CalendarDays } from "lucide-react";

import { WeekView } from "@/components/portal/week-view";
import { CourseBadge, EmptyNote, LargeTitle, Row, RowList, SectionCard } from "@/components/portal/ui/primitives";
import { requireRole } from "@/lib/auth/dal";
import { weekdayInTimeZone, WEEKDAY_NAMES } from "@/lib/format";
import { getCurrentCalendar, getSchedule, getStudentClasses } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Horario" };

/** Semana + materias inscritas. */
export default async function StudentSchedulePage() {
  await requireRole("alumno");
  const [entries, classes, calendar] = await Promise.all([getSchedule(), getStudentClasses(), getCurrentCalendar()]);
  const totalCredits = classes.reduce((s, c) => s + c.course.credits, 0);

  return (
    <>
      <LargeTitle eyebrow={`Calendario ${calendar} · ${classes.length} materias · ${totalCredits} créditos`} title="Horario" />

      {entries.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={CalendarDays} title="Sin materias inscritas" description="Arma tu horario para ver tu semana aquí." />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <WeekView entries={entries} today={weekdayInTimeZone(new Date())} />

          <SectionCard title="Materias inscritas" bodyClassName="pb-1.5">
            <RowList className="border-t border-border">
              {classes.map(({ group, course }) => (
                <Row
                  key={group.id}
                  href={`/alumno/clases/${group.id}`}
                  leading={<CourseBadge name={course.name} color={group.lms.color} />}
                  title={course.name}
                  subtitle={
                    <>
                      {group.professorName} · NRC {group.id}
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
                      <span className="block text-[17px] font-semibold text-foreground tabular-nums">{course.credits}</span>créditos
                    </span>
                  }
                />
              ))}
            </RowList>
          </SectionCard>
        </div>
      )}
    </>
  );
}
