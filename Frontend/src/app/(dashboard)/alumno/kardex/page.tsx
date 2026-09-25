/**
 * Página "Kardex y promedios" ("/alumno/kardex").
 *
 * Indicadores: promedio general, créditos (con avance), materias aprobadas y
 * materias pendientes por reprobación. Debajo, el historial agrupado por
 * calendario escolar con el promedio de cada uno. Las calificaciones
 * reprobatorias se resaltan en rojo y los extraordinarios se etiquetan.
 */
import type { Metadata } from "next";
import { BookOpenCheck, CircleAlert, GraduationCap, ListChecks } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth/dal";
import { formatGrade } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getKardexView, getStudentProfile } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Kardex y promedios" };

/** Resumen académico e historial por calendario (el más reciente primero). */
export default async function StudentKardexPage() {
  const user = await requireRole("alumno");
  const profile = getStudentProfile(user.code);
  const kardex = getKardexView(user.code);
  const creditsPct = (kardex.approvedCredits / kardex.requiredCredits) * 100;

  return (
    <>
      <PageHeader
        title="Kardex y promedios"
        description={`${profile?.career ?? ""} (${profile?.careerKey ?? ""}) · Ingreso ${profile?.admissionCalendar ?? "—"} · Tutor: ${profile?.tutor ?? "—"}`}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={GraduationCap} label="Promedio general" value={formatGrade(kardex.generalAverage)} />
        <StatCard icon={BookOpenCheck} label="Créditos aprobados" value={`${kardex.approvedCredits}/${kardex.requiredCredits}`}>
          <Progress value={creditsPct} aria-label="Avance de créditos" />
          <p className="text-xs text-muted-foreground">{creditsPct.toFixed(1)} % del plan</p>
        </StatCard>
        <StatCard icon={ListChecks} label="Materias aprobadas" value={String(kardex.approvedCount)} />
        <StatCard
          icon={CircleAlert}
          label="Materias por acreditar"
          value={String(kardex.pendingFailedCount)}
          hint="Cursadas sin calificación aprobatoria"
        />
      </div>

      <div className="flex flex-col gap-6">
        {/* Se invierte el orden para mostrar primero el calendario más reciente */}
        {[...kardex.calendars].reverse().map(({ calendar, rows, average }) => (
          <Card key={calendar}>
            <CardHeader>
              <CardTitle>Calendario {calendar}</CardTitle>
              <CardAction className="text-sm text-muted-foreground">
                Promedio: <span className="font-semibold text-foreground tabular-nums">{formatGrade(average)}</span>
              </CardAction>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Clave</TableHead>
                    <TableHead>Materia</TableHead>
                    <TableHead className="text-right">Créditos</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="pr-4 text-right">Calificación</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(({ entry, course, passed }) => (
                    <TableRow key={`${entry.courseKey}-${entry.type}`}>
                      <TableCell className="pl-4 font-mono text-xs">{course.key}</TableCell>
                      <TableCell>{course.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{course.credits}</TableCell>
                      <TableCell>
                        {entry.type === "extraordinario" ? (
                          <Badge variant="outline">Extraordinario</Badge>
                        ) : (
                          <span className="text-muted-foreground">Ordinario</span>
                        )}
                      </TableCell>
                      <TableCell className={cn("pr-4 text-right font-semibold tabular-nums", !passed && "text-destructive")}>
                        {entry.grade}
                        {!passed && <span className="ml-1 text-xs font-normal">(NA)</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        NA = No acreditada (calificación menor a 60). El promedio general considera todas las calificaciones registradas.
      </p>
    </>
  );
}
