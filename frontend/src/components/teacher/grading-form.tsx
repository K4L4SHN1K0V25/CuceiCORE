"use client";

/**
 * Lista de evaluación de una actividad: una fila por alumno del grupo con su
 * estado, su entrega (archivos descargables, fecha y comentario) y campos
 * para asentar la calificación y la retroalimentación.
 *
 * Sirve para ambas modalidades:
 *  - En línea: el profesor descarga los archivos y califica.
 *  - Presencial: no hay entrega; el profesor solo asienta la calificación.
 *
 * Todas las filas se guardan juntas con un solo botón (Server Action
 * `gradeTask`). Los campos son controlados para permitir "llenar vacíos" con
 * un mismo valor (p. ej. 0 a quienes no entregaron o 100 en una
 * participación) y para marcar las filas modificadas antes de guardar.
 */
import { useActionState, useEffect, useState, useTransition } from "react";
import { Download, Loader2, Save, Wand2 } from "lucide-react";
import { toast } from "sonner";

import { TaskStatusBadge } from "@/components/shared/status-badges";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ActionState } from "@/lib/actions/student";
import { gradeTask } from "@/lib/actions/teacher";
import { formatDateTime, formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { GradingRow } from "@/services/teacher";
import type { TaskMode } from "@/types/lms";

interface GradingFormProps {
  classId: string;
  taskId: string;
  mode: TaskMode;
  rows: GradingRow[];
}

const INITIAL: ActionState = {};

/** Valores iniciales de los campos, a partir de lo guardado. */
function initialValues(rows: GradingRow[]) {
  return Object.fromEntries(
    rows.map((r) => [r.student.code, { grade: r.submission?.grade?.toString() ?? "", feedback: r.submission?.feedback ?? "" }]),
  );
}

/** Tabla editable de calificaciones de una actividad. */
export function GradingForm({ classId, taskId, mode, rows }: GradingFormProps) {
  const [state, formAction, isPending] = useActionState(gradeTask, INITIAL);
  const [, startTransition] = useTransition();
  const [values, setValues] = useState(() => initialValues(rows));
  const [fillValue, setFillValue] = useState("");

  // Cuando el servidor devuelve datos nuevos (tras guardar), se re-sincronizan los campos.
  const [prevRows, setPrevRows] = useState(rows);
  if (rows !== prevRows) {
    setPrevRows(rows);
    setValues(initialValues(rows));
  }

  useEffect(() => {
    if (state.ok) toast.success(state.message ?? "Calificaciones guardadas.");
    else if (state.error) toast.error(state.error);
  }, [state]);

  const saved = initialValues(rows);
  /** Una fila está "modificada" si difiere de lo guardado. */
  const isDirty = (code: string) =>
    values[code].grade.trim() !== saved[code].grade || values[code].feedback.trim() !== saved[code].feedback;
  const dirtyCount = rows.filter((r) => isDirty(r.student.code)).length;

  /** Actualiza un campo de un alumno. */
  const setField = (code: string, field: "grade" | "feedback", value: string) =>
    setValues((v) => ({ ...v, [code]: { ...v[code], [field]: value } }));

  /** Pone `fillValue` en todas las calificaciones vacías. */
  const fillEmpty = () => {
    if (!/^\d{1,3}$/.test(fillValue) || Number(fillValue) > 100) {
      toast.error("Escribe una calificación entera de 0 a 100.");
      return;
    }
    setValues((v) =>
      Object.fromEntries(Object.entries(v).map(([code, f]) => [code, f.grade.trim() === "" ? { ...f, grade: fillValue } : f])),
    );
  };

  /** Envía todos los campos con la acción `gradeTask`. */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(() => formAction(new FormData(event.currentTarget)));
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="taskId" value={taskId} />

      {/* Herramienta para llenar vacíos */}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="fill" className="text-xs text-muted-foreground">
            Asignar a quienes no tienen calificación
          </label>
          <Input
            id="fill"
            inputMode="numeric"
            placeholder="0-100"
            className="w-24 rounded-[10px] border-0 bg-foreground/[0.06] shadow-none"
            value={fillValue}
            onChange={(e) => setFillValue(e.target.value)}
          />
        </div>
        <Button type="button" variant="outline" onClick={fillEmpty}>
          <Wand2 /> Llenar vacíos
        </Button>
      </div>

      {/* Sin borde propio: la superficie de la página ya la enmarca */}
      <div className="-mx-1 overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Alumno</TableHead>
              <TableHead>Estado</TableHead>
              {mode === "online" && <TableHead>Entrega</TableHead>}
              <TableHead className="w-28">Calificación</TableHead>
              <TableHead className="min-w-56">Retroalimentación</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ student, submission, status }) => {
              const error = state.fieldErrors?.[student.code]?.[0];
              return (
                <TableRow key={student.code} className={cn(isDirty(student.code) && "bg-amber-500/5")}>
                  <TableCell>
                    <span className="block font-medium">{student.name}</span>
                    <span className="font-mono text-xs text-muted-foreground">{student.code}</span>
                  </TableCell>
                  <TableCell>
                    <TaskStatusBadge status={status} />
                  </TableCell>
                  {mode === "online" && (
                    <TableCell className="max-w-72">
                      {submission?.submittedAt ? (
                        <div className="flex flex-col gap-1">
                          {submission.files.map((f) => (
                            // Las entregas sembradas no tienen contenido real; la ruta responde 404.
                            <a
                              key={f.id}
                              href={`/api/archivos/${f.id}`}
                              download
                              className="flex items-center gap-1.5 text-xs text-primary hover:underline"
                            >
                              <Download className="size-3.5 shrink-0" aria-hidden />
                              <span className="truncate">{f.name}</span>
                              <span className="shrink-0 text-muted-foreground">{formatFileSize(f.size)}</span>
                            </a>
                          ))}
                          <span className="text-xs text-muted-foreground">{formatDateTime(submission.submittedAt)}</span>
                          {submission.comment && <span className="text-xs italic text-muted-foreground">“{submission.comment}”</span>}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Sin entrega</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    <Input
                      name={`grade-${student.code}`}
                      inputMode="numeric"
                      placeholder="—"
                      className="w-20 rounded-[10px] text-center font-semibold tabular-nums border-0 bg-foreground/[0.06] shadow-none aria-invalid:ring-2 aria-invalid:ring-destructive"
                      value={values[student.code].grade}
                      onChange={(e) => setField(student.code, "grade", e.target.value)}
                      aria-label={`Calificación de ${student.name}`}
                      aria-invalid={!!error}
                    />
                    {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
                  </TableCell>
                  <TableCell>
                    <Input
                      name={`feedback-${student.code}`}
                      maxLength={500}
                      placeholder="Comentario (opcional)"
                      className="rounded-[10px] border-0 bg-foreground/[0.06] shadow-none"
                      value={values[student.code].feedback}
                      onChange={(e) => setField(student.code, "feedback", e.target.value)}
                      aria-label={`Retroalimentación para ${student.name}`}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="text-sm text-muted-foreground">
          {dirtyCount === 0 ? "Sin cambios pendientes." : `${dirtyCount} ${dirtyCount === 1 ? "fila modificada" : "filas modificadas"}.`}
        </span>
        <Button type="submit" disabled={isPending || dirtyCount === 0}>
          {isPending ? <Loader2 className="animate-spin" /> : <Save />}
          Guardar calificaciones
        </Button>
      </div>
    </form>
  );
}
