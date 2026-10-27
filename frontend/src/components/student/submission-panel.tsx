"use client";

/**
 * Panel "Tu trabajo" del detalle de una tarea en línea.
 *
 * Según el estado muestra:
 *  - Sin entrega: selector de archivos (varios), comentario opcional y botón
 *    "Entregar". Los archivos se validan en el navegador (cantidad y tamaño)
 *    antes de enviarlos, y de nuevo en el servidor.
 *  - Entregada (sin calificar): los archivos entregados y "Anular entrega".
 *  - Calificada: la calificación y la retroalimentación del profesor.
 *
 * El envío usa la Server Action `submitTask` mediante `useActionState`. Como
 * la lista de archivos se maneja en estado de React (para poder quitar
 * archivos uno por uno), el `FormData` se construye manualmente al enviar.
 */
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { FileUp, Loader2, Paperclip, Send, Undo2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_SUBMISSION_BYTES, MAX_SUBMISSION_FILES } from "@/config/lms";
import { submitTask, unsubmitTask, type ActionState } from "@/lib/actions/student";
import { formatDateTime, formatFileSize } from "@/lib/format";
import type { StudentTaskStatus, Submission } from "@/types/lms";

interface SubmissionPanelProps {
  classId: string;
  taskId: string;
  status: StudentTaskStatus;
  submission?: Submission;
}

/** Estado inicial de la acción: sin errores. */
const INITIAL: ActionState = {};

/** Panel de entrega con sus tres modos: entregar, entregada y calificada. */
export function SubmissionPanel({ classId, taskId, status, submission }: SubmissionPanelProps) {
  const [state, formAction, isSubmitting] = useActionState(submitTask, INITIAL);
  const [isUndoing, startUndo] = useTransition();
  const [, startSubmit] = useTransition();
  const [files, setFiles] = useState<File[]>([]);
  const [clientError, setClientError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Notifica el resultado de cada envío. `state` es un objeto nuevo en cada
  // respuesta de la acción, por lo que el efecto se ejecuta una vez por envío.
  // (La lista de archivos no se limpia aquí: la página remonta este panel con
  // `key={status}` cuando la tarea pasa a "entregada".)
  useEffect(() => {
    if (state.ok) toast.success("Tarea entregada correctamente.");
    else if (state.error) toast.error(state.error);
  }, [state]);

  /** Agrega los archivos elegidos a la lista, validando cantidad y tamaño total. */
  const handleFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files, ...Array.from(list)];
    const total = next.reduce((sum, f) => sum + f.size, 0);
    if (next.length > MAX_SUBMISSION_FILES) {
      setClientError(`Puedes adjuntar como máximo ${MAX_SUBMISSION_FILES} archivos.`);
    } else if (total > MAX_SUBMISSION_BYTES) {
      setClientError("El tamaño total no puede superar 5 MB.");
    } else {
      setClientError(null);
      setFiles(next);
    }
    // Se limpia el input para poder volver a elegir el mismo archivo si se quitó.
    if (inputRef.current) inputRef.current.value = "";
  };

  /** Construye el FormData con los archivos del estado y ejecuta la acción. */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    files.forEach((file) => formData.append("files", file));
    // Las acciones de `useActionState` invocadas manualmente deben ir dentro de una transición.
    startSubmit(() => formAction(formData));
  };

  /** Anula la entrega y muestra el resultado. */
  const handleUndo = () => {
    startUndo(async () => {
      const result = await unsubmitTask(classId, taskId);
      if (result.ok) toast.success("Entrega anulada. Puedes volver a entregar.");
      else if (result.error) toast.error(result.error);
    });
  };

  // ---------------------------------------------------------------- Calificada
  if (status === "calificada" && submission) {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-lg bg-primary/10 p-4 text-center">
          <p className="text-sm text-muted-foreground">Calificación</p>
          <p className="font-heading text-4xl font-semibold text-primary tabular-nums">
            {submission.grade}
            <span className="text-lg text-muted-foreground">/100</span>
          </p>
        </div>
        {submission.feedback && (
          <div>
            <p className="mb-1 text-sm font-medium">Comentario del profesor</p>
            <p className="rounded-lg border bg-muted/40 p-3 text-sm [overflow-wrap:anywhere]">{submission.feedback}</p>
          </div>
        )}
        <SubmittedFiles submission={submission} />
      </div>
    );
  }

  // ---------------------------------------------------------------- Entregada
  if ((status === "entregada" || status === "entregada-tarde") && submission) {
    return (
      <div className="flex flex-col gap-4">
        <SubmittedFiles submission={submission} />
        <Button variant="outline" onClick={handleUndo} disabled={isUndoing}>
          {isUndoing ? <Loader2 className="animate-spin" /> : <Undo2 />}
          Anular entrega
        </Button>
      </div>
    );
  }

  // ---------------------------------------------------------------- Por entregar
  const filesError = clientError ?? state.fieldErrors?.files?.[0];
  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="taskId" value={taskId} />

      {/* Input de archivos oculto; se abre con el botón "Agregar archivos" */}
      <input
        ref={inputRef}
        type="file"
        multiple
        className="sr-only"
        id="files"
        onChange={(e) => handleFiles(e.target.files)}
        aria-describedby="files-help"
      />
      <Button type="button" variant="outline" onClick={() => inputRef.current?.click()}>
        <FileUp /> Agregar archivos
      </Button>
      <p id="files-help" className="-mt-2 text-xs text-muted-foreground">
        Hasta {MAX_SUBMISSION_FILES} archivos, 5 MB en total.
      </p>

      {files.length > 0 && (
        <ul className="flex flex-col gap-2">
          {files.map((file, i) => (
            <li key={`${file.name}-${i}`} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
              <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={`Quitar ${file.name}`}
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {filesError && <p className="text-xs text-destructive">{filesError}</p>}

      <div className="flex flex-col gap-2">
        <Label htmlFor="comment">Comentario privado (opcional)</Label>
        <Textarea id="comment" name="comment" rows={3} maxLength={500} placeholder="Mensaje para tu profesor" />
      </div>

      <Button type="submit" disabled={isSubmitting || files.length === 0}>
        {isSubmitting ? <Loader2 className="animate-spin" /> : <Send />}
        {status === "faltante" ? "Entregar con retraso" : "Entregar"}
      </Button>
    </form>
  );
}

/** Lista de archivos entregados, con la fecha de entrega y el comentario del alumno. */
function SubmittedFiles({ submission }: { submission: Submission }) {
  if (!submission.submittedAt) return null;
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">Entregado el {formatDateTime(submission.submittedAt)}</p>
      <ul className="flex flex-col gap-2">
        {submission.files.map((file) => (
          <li key={file.id}>
            {/* Descarga desde la ruta protegida; las entregas sembradas no tienen contenido y responden 404 */}
            <a
              href={`/api/archivos/${file.id}`}
              download
              className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-muted/60"
            >
              <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <span className="text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
            </a>
          </li>
        ))}
      </ul>
      {submission.comment && <p className="text-sm text-muted-foreground italic [overflow-wrap:anywhere]">“{submission.comment}”</p>}
    </div>
  );
}
