/**
 * Página "Kardex y promedios" ("/alumno/kardex").
 *
 * Indicadores: promedio general, créditos (con avance), materias aprobadas y
 * materias pendientes por reprobación. Debajo, el historial agrupado por
 * calendario escolar con el promedio de cada uno. Cada calificación se pinta
 * por rango (ver `gradeTone`) y los extraordinarios se etiquetan.
 */
import type { Metadata } from "next";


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

/** Color de una calificación por rango: excelente, buena, suficiente o no acreditada. */
function gradeTone(grade: number) {
  if (grade >= 90) return "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300";
  if (grade >= 80) return "bg-sky-500/15 text-sky-800 dark:text-sky-300";
  if (grade >= 60) return "bg-amber-500/15 text-amber-800 dark:text-amber-300";
  return "bg-destructive/10 text-destructive";
}

/** Resumen académico e historial por calendario (el más reciente primero). */
export default async function StudentKardexPage() {
  await requireRole("alumno");
  const profile = await getStudentProfile();
  const kardex = await getKardexView();
  const creditsPct = (kardex.approvedCredits / kardex.requiredCredits) * 100;

  return (
    <>
      <PageHeader
        title="Kardex y promedios"
        description={`${profile?.career ?? ""} (${profile?.careerKey ?? ""}) · Ingreso ${profile?.admissionCalendar ?? "—"} · Tutor: ${profile?.tutor ?? "—"}`}
      />

      <div className="stagger mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {/* Franja de color por indicador para distinguirlos de un vistazo */}
        <StatCard label="Promedio general" value={formatGrade(kardex.generalAverage)} className="border-l-4 border-l-emerald-600" />
        <StatCard label="Créditos aprobados" className="border-l-4 border-l-blue-700" value={`${kardex.approvedCredits}/${kardex.requiredCredits}`}>
          <Progress value={creditsPct} aria-label="Avance de créditos" />
          <p className="text-xs text-muted-foreground">{creditsPct.toFixed(1)} % del plan</p>
        </StatCard>
        <StatCard label="Materias aprobadas" value={String(kardex.approvedCount)} className="border-l-4 border-l-violet-600" />
        <StatCard
          label="Materias por acreditar"
          value={String(kardex.pendingFailedCount)}
          hint="Cursadas sin calificación aprobatoria"
          className={cn("border-l-4", kardex.pendingFailedCount > 0 ? "border-l-destructive" : "border-l-amber-500")}
        />
      </div>

      <div className="flex flex-col gap-6">
        {/* Se invierte el orden para mostrar primero el calendario más reciente */}
        {[...kardex.calendars].reverse().map(({ calendar, rows, average }) => (
          <Card key={calendar}>
            <CardHeader>
              <CardTitle>Calendario {calendar}</CardTitle>
              <CardAction className="text-sm text-muted-foreground">
                Promedio:{" "}
                <span className={cn("rounded-md px-2 py-0.5 font-semibold tabular-nums", average !== null && gradeTone(average))}>{formatGrade(average)}</span>
              </CardAction>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-primary/5 hover:bg-primary/5">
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
                      <TableCell className="pr-4 text-right">
                        <span className={cn("inline-block min-w-10 rounded-md px-2 py-0.5 text-center font-semibold tabular-nums", gradeTone(entry.grade))}>
                          {entry.grade}
                          {!passed && <span className="ml-1 text-xs font-normal">(NA)</span>}
                        </span>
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
        Colores: verde 90–100, azul 80–89, ámbar 60–79, rojo NA = No acreditada (calificación menor a 60). El promedio general considera todas las calificaciones registradas.
      </p>
    </>
  );
}
