/**
 * Libreta de calificaciones de un grupo (igual al mockup "Profesor ·
 * Calificaciones"): matriz alumnos × actividades en una superficie blanca.
 *
 *  - Encabezado: cada actividad con su peso debajo ("20 % · pres.") y enlace
 *    a su detalle; la última columna, "Promedio parcial", teñida de azul.
 *  - Celdas: la calificación (roja si reprueba) o el estado: "Sin entrega"
 *    (faltante) en pastilla, "Por calificar" (entregada o presencial
 *    realizada) en ámbar y "—" si aún no vence.
 *  - Alumnos en riesgo (promedio < 60): fila con tinte rojo y pastilla.
 *  - Pie: el promedio de cada actividad y del grupo.
 * La primera columna queda fija al desplazarse en horizontal (móvil).
 * Los cálculos vienen de `getGradebook` (services/teacher.ts).
 */
import Link from "next/link";

import { Chip } from "@/components/portal/ui/primitives";
import { isPassing } from "@/lib/academic";
import { formatGrade } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Gradebook, GradebookCell } from "@/services/teacher";

/** Contenido de una celda: calificación o estado. */
function Cell({ cell }: { cell: GradebookCell }) {
  if (cell.grade !== undefined) {
    return <span className={cn("font-medium", !isPassing(cell.grade) && "text-destructive")}>{cell.grade}</span>;
  }
  if (cell.status === "faltante") return <Chip>Sin entrega</Chip>;
  if (cell.status === "entregada" || cell.status === "entregada-tarde" || cell.status === "presencial") return <Chip tone="amber">Por calificar</Chip>;
  return (
    <span className="text-muted-foreground" title="Aún no vence">
      —<span className="sr-only">Aún no vence</span>
    </span>
  );
}

export function GradebookTable({ gradebook }: { gradebook: Gradebook }) {
  const { group, tasks, rows, taskAverages } = gradebook;
  if (tasks.length === 0) {
    return <p className="st-surface p-5 text-sm text-muted-foreground">Este grupo aún no tiene actividades publicadas.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="st-surface overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-foreground/[0.025] text-xs text-muted-foreground">
              {/* Primera columna fija para no perder el nombre al desplazarse */}
              <th className="sticky left-0 z-10 bg-card px-[18px] py-2.5 text-left align-bottom font-semibold">Alumno</th>
              {tasks.map((t) => (
                <th key={t.id} className="min-w-24 px-3 py-2.5 text-center align-bottom font-semibold">
                  <Link href={`/profesor/clases/${group.id}/tareas/${t.id}`} className="line-clamp-2 block hover:text-foreground hover:underline">
                    {t.title}
                  </Link>
                  <span className="block text-[11px] font-medium">
                    {t.weight} %{t.mode === "presencial" && " · pres."}
                  </span>
                </th>
              ))}
              <th className="bg-primary/[0.08] px-3 py-2.5 text-center align-bottom font-semibold text-primary">
                Promedio<span className="block text-[11px] font-medium">parcial</span>
              </th>
            </tr>
          </thead>
          <tbody className="st-stagger">
            {rows.map((row) => {
              const avg = row.grades.currentAverage;
              const risk = avg !== null && !isPassing(avg);
              return (
                <tr key={row.student.code} className={cn("border-t border-border", risk && "bg-destructive/[0.04]")}>
                  <td className="sticky left-0 z-10 max-w-48 bg-card px-[18px] py-2.5 sm:max-w-72">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="font-medium [overflow-wrap:anywhere]">{row.student.name}</span>
                      {risk && <Chip tone="red">En riesgo</Chip>}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">{row.student.code}</span>
                  </td>
                  {row.cells.map((cell, i) => (
                    <td key={tasks[i]!.id} className="px-3 py-2.5 text-center tabular-nums">
                      <Cell cell={cell} />
                    </td>
                  ))}
                  <td className={cn("bg-primary/[0.05] px-3 py-2.5 text-center font-bold tabular-nums", risk && "text-destructive")}>{formatGrade(avg)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-border text-[13px] text-muted-foreground">
              <td className="sticky left-0 z-10 bg-card px-[18px] py-2.5 font-medium">Promedio por actividad</td>
              {taskAverages.map((a, i) => (
                <td key={tasks[i]!.id} className="px-3 py-2.5 text-center tabular-nums">
                  {formatGrade(a)}
                </td>
              ))}
              <td className="bg-primary/[0.08] px-3 py-2.5 text-center font-bold text-primary tabular-nums">{formatGrade(gradebook.groupAverage)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Las tareas presenciales se califican en su actividad, sin archivo. El promedio parcial pondera solo lo ya evaluado.
      </p>
    </div>
  );
}
