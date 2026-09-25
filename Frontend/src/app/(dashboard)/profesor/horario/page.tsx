/**
 * Página "Horario" del profesor ("/profesor/horario").
 *
 * Muestra la cuadrícula semanal con todos los grupos que imparte y, debajo,
 * una tabla con NRC, materia, sección, sesiones y número de alumnos. Reutiliza
 * la misma cuadrícula que el portal del alumno (`components/shared/schedule-grid`).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ScheduleGrid } from "@/components/shared/schedule-grid";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toMinutes } from "@/lib/academic";
import { requireRole } from "@/lib/auth/dal";
import { weekdayInTimeZone, WEEKDAY_NAMES } from "@/lib/format";
import { CURRENT_CALENDAR } from "@/mocks/data/students";
import { getTeacherClasses, getTeacherSchedule } from "@/services/teacher";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Horario · Profesor" };

/** Cuadrícula semanal + tabla de grupos a cargo. */
export default async function TeacherSchedulePage() {
  const user = await requireRole("profesor");
  const entries = getTeacherSchedule(user.code);
  const classes = getTeacherClasses(user.code);
  // Horas frente a grupo por semana: suma de la duración de todas las sesiones.
  const weeklyHours = entries.reduce((sum, e) => sum + (toMinutes(e.session.end) - toMinutes(e.session.start)), 0) / 60;

  return (
    <>
      <PageHeader
        title="Horario"
        description={`Calendario ${CURRENT_CALENDAR} · ${classes.length} grupos · ${Math.round(weeklyHours)} horas frente a grupo por semana`}
      />

      {entries.length === 0 ? (
        <EmptyState icon={CalendarDays} title="Sin grupos asignados" />
      ) : (
        <>
          <ScheduleGrid entries={entries} today={weekdayInTimeZone(new Date())} basePath="/profesor/clases" />

          <h2 className="mt-8 mb-3 font-heading text-lg font-medium">Grupos a cargo</h2>
          <div className="overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>NRC</TableHead>
                  <TableHead>Materia</TableHead>
                  <TableHead>Sesiones</TableHead>
                  <TableHead className="text-right">Alumnos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classes.map(({ group, course, studentCount }) => (
                  <TableRow key={group.id}>
                    <TableCell className="font-mono text-xs">{group.id}</TableCell>
                    <TableCell>
                      <Link href={`/profesor/clases/${group.id}`} className="font-medium hover:underline">
                        {course.name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {course.key} · {group.section}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs">
                      {/* Una línea por sesión: "Lunes 07:00–08:55 · Módulo X · Aula 12" */}
                      {group.sessions.map((s) => (
                        <span key={s.day} className="block whitespace-nowrap">
                          {WEEKDAY_NAMES[s.day]} {s.start}–{s.end} · {s.room}
                        </span>
                      ))}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{studentCount}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </>
  );
}
