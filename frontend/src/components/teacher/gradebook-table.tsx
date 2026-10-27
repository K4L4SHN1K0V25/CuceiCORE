/**
 * Libreta de calificaciones de un grupo (matriz alumnos × actividades).
 *
 * Cada celda muestra la calificación o, si aún no la hay, una marca del
 * estado: "E" entregada sin calificar, "F" faltante, "P" presencial por
 * calificar y "·" todavía no vence. Al final de cada fila van los puntos
 * acumulados (sobre 100), el promedio actual y si el alumno va aprobando.
 * El pie muestra el promedio de cada actividad.
 *
 * Los cálculos vienen de `getGradebook` (services/teacher.ts), que usa las
 * mismas funciones que el portal del alumno.
 */
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isPassing } from "@/lib/academic";
import { formatGrade } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Gradebook, GradebookCell } from "@/services/teacher";

/** Marca y color de una celda sin calificación, según el estado. */
const CELL_MARKS: Partial<Record<GradebookCell["status"], { mark: string; className: string; label: string }>> = {
  entregada: { mark: "E", className: "text-amber-600 dark:text-amber-400", label: "Entregada, sin calificar" },
  "entregada-tarde": { mark: "E", className: "text-amber-600 dark:text-amber-400", label: "Entregada tarde, sin calificar" },
  faltante: { mark: "F", className: "text-destructive", label: "Faltante" },
  presencial: { mark: "P", className: "text-violet-600 dark:text-violet-400", label: "Presencial por calificar" },
  pendiente: { mark: "·", className: "text-muted-foreground", label: "Aún no vence" },
};

/** Contenido de una celda: calificación (roja si reprueba) o marca de estado. */
function Cell({ cell }: { cell: GradebookCell }) {
  if (cell.grade !== undefined) {
    return <span className={cn(!isPassing(cell.grade) && "text-destructive")}>{cell.grade}</span>;
  }
  const mark = CELL_MARKS[cell.status];
  return mark ? (
    <span className={cn("font-medium", mark.className)} title={mark.label}>
      {mark.mark}
      <span className="sr-only"> ({mark.label})</span>
    </span>
  ) : null;
}

/** Tabla de la libreta con leyenda. */
export function GradebookTable({ gradebook }: { gradebook: Gradebook }) {
  const { group, tasks, rows, taskAverages } = gradebook;

  if (tasks.length === 0) {
    return <p className="text-sm text-muted-foreground">Este grupo aún no tiene actividades publicadas.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              {/* Primera columna fija para no perder el nombre al desplazarse; más angosta en
                  móvil (el nombre pasa a dos líneas) para que se vean más actividades */}
              <TableHead className="sticky left-0 z-10 max-w-40 min-w-36 bg-background sm:max-w-64 sm:min-w-52">Alumno</TableHead>
              {tasks.map((t) => (
                <TableHead key={t.id} className="min-w-20 text-center align-bottom">
                  <Link
                    href={`/profesor/clases/${group.id}/tareas/${t.id}`}
                    className="line-clamp-2 block max-w-28 text-xs leading-tight font-medium whitespace-normal hover:underline"
                    title={t.title}
                  >
                    {t.title}
                  </Link>
                  <span className="text-xs font-normal text-muted-foreground">{t.weight} %</span>
                </TableHead>
              ))}
              <TableHead className="text-right">Puntos</TableHead>
              <TableHead className="text-right">Promedio</TableHead>
              <TableHead>Situación</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.student.code}>
                {/* Con tope de ancho: un nombre largo no puede tapar las calificaciones */}
                <TableCell className="sticky left-0 z-10 max-w-40 bg-background sm:max-w-64">
                  <span className="block font-medium whitespace-normal [overflow-wrap:anywhere] sm:truncate" title={row.student.name}>{row.student.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{row.student.code}</span>
                </TableCell>
                {row.cells.map((cell, i) => (
                  <TableCell key={tasks[i].id} className="text-center tabular-nums">
                    <Cell cell={cell} />
                  </TableCell>
                ))}
                {/* Puntos acumulados sobre la calificación final (máximo 100) */}
                <TableCell className="text-right tabular-nums">{row.grades.earnedPoints.toFixed(1)}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{formatGrade(row.grades.currentAverage)}</TableCell>
                <TableCell>
                  {row.grades.currentAverage === null ? (
                    <span className="text-xs text-muted-foreground">Sin evaluar</span>
                  ) : isPassing(row.grades.currentAverage) ? (
                    <Badge className="border-transparent bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">Aprobando</Badge>
                  ) : (
                    <Badge className="border-transparent bg-destructive/10 text-destructive">En riesgo</Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="sticky left-0 z-10 bg-muted">Promedio por actividad</TableCell>
              {taskAverages.map((avg, i) => (
                <TableCell key={tasks[i].id} className="text-center tabular-nums">
                  {formatGrade(avg)}
                </TableCell>
              ))}
              <TableCell />
              <TableCell className="text-right tabular-nums">{formatGrade(gradebook.groupAverage)}</TableCell>
              <TableCell />
            </TableRow>
          </TableFooter>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        E: entregada sin calificar · F: faltante · P: presencial por calificar · ·: aún no vence. Puntos = Σ(calificación ×
        ponderación / 100); promedio = puntos ÷ ponderación evaluada × 100.
      </p>
    </div>
  );
}
