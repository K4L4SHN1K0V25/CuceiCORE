/**
 * Página "Horario" ("/alumno/horario").
 *
 * Muestra la cuadrícula semanal y, debajo, la lista de materias inscritas con
 * profesor, NRC, créditos y aulas.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ScheduleGrid } from "@/components/student/schedule-grid";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth/dal";
import { weekdayInTimeZone, WEEKDAY_NAMES } from "@/lib/format";
import { CURRENT_CALENDAR } from "@/mocks/data/students";
import { getSchedule, getStudentClasses } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Horario" };

/** Cuadrícula semanal + tabla de materias inscritas. */
export default async function StudentSchedulePage() {
  const user = await requireRole("alumno");
  const entries = getSchedule(user.code);
  const classes = getStudentClasses(user.code);
  const totalCredits = classes.reduce((s, c) => s + c.course.credits, 0);

  return (
    <>
      <PageHeader
        title="Horario"
        description={`Calendario ${CURRENT_CALENDAR} · ${classes.length} materias · ${totalCredits} créditos inscritos`}
      />

      {entries.length === 0 ? (
        <EmptyState icon={CalendarDays} title="Sin materias inscritas" />
      ) : (
        <>
          <ScheduleGrid entries={entries} today={weekdayInTimeZone(new Date())} />

          <h2 className="mt-8 mb-3 font-heading text-lg font-medium">Materias inscritas</h2>
          <div className="overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>NRC</TableHead>
                  <TableHead>Materia</TableHead>
                  <TableHead>Profesor</TableHead>
                  <TableHead>Sesiones</TableHead>
                  <TableHead className="text-right">Créditos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {classes.map(({ group, course }) => (
                  <TableRow key={group.id}>
                    <TableCell className="font-mono text-xs">{group.id}</TableCell>
                    <TableCell>
                      <Link href={`/alumno/clases/${group.id}`} className="font-medium hover:underline">
                        {course.name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {course.key} · {group.section}
                      </span>
                    </TableCell>
                    <TableCell>{group.professorName}</TableCell>
                    <TableCell className="text-xs">
                      {/* Una línea por sesión: "Lunes 07:00–08:55 · Módulo X · Aula 12" */}
                      {group.sessions.map((s) => (
                        <span key={s.day} className="block whitespace-nowrap">
                          {WEEKDAY_NAMES[s.day]} {s.start}–{s.end} · {s.room}
                        </span>
                      ))}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{course.credits}</TableCell>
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
