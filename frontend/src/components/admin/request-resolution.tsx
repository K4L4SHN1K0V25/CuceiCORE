"use client";

/**
 * Botones "Aprobar" y "Rechazar" de una solicitud activa, cada uno con su
 * diálogo de confirmación.
 *
 *  - Aprobar: comentario para el alumno (p. ej. dónde recoger un documento
 *    impreso); en aclaraciones y credenciales es la respuesta y es
 *    obligatoria. En altas y bajas explica el cambio que se aplicará al grupo
 *    y se deshabilita si la validación no pasa.
 *  - Rechazar: el motivo es obligatorio; se ofrecen motivos frecuentes que
 *    rellenan la caja de texto.
 * Ambos envían el formulario a la Server Action `resolveRequest`.
 */
import { useActionState, useEffect, useState, useTransition } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { resolveRequest } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/student";

const INITIAL: ActionState = {};

/** Motivos de rechazo frecuentes (se pueden editar después de elegirlos). */
const REJECT_REASONS = [
  "Tienes un adeudo pendiente. Regulariza tu situación y vuelve a solicitar.",
  "La información de la solicitud está incompleta. Revisa los datos y envía una nueva solicitud.",
  "El grupo solicitado ya no tiene cupo. Elige otro grupo en una nueva solicitud.",
  "El periodo para este movimiento ya concluyó según el calendario escolar.",
];

interface RequestResolutionProps {
  requestId: string;
  /** Texto sugerido para el comentario de aprobación. */
  approveHint: string;
  /** Descripción del efecto al aprobar (altas y bajas). */
  effect?: string;
  /** `false` cuando el alta o la baja ya no se puede aplicar. */
  canApprove: boolean;
  /** `true` si al aprobar hay que escribir la respuesta (aclaraciones y credenciales). */
  answerRequired?: boolean;
}

/** Par de botones con sus diálogos. */
export function RequestResolution({ requestId, approveHint, effect, canApprove, answerRequired = false }: RequestResolutionProps) {
  const [state, formAction, isPending] = useActionState(resolveRequest, INITIAL);
  const [, startTransition] = useTransition();
  // Diálogo abierto: ninguno, aprobar o rechazar.
  const [open, setOpen] = useState<"aprobada" | "rechazada" | null>(null);
  const [note, setNote] = useState("");

  // Resultado de la acción: al tener éxito se cierra el diálogo.
  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Solicitud resuelta.");
      setOpen(null);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  /** Abre un diálogo con la caja de comentario vacía (o con la sugerencia al aprobar). */
  const openDialog = (decision: "aprobada" | "rechazada") => {
    setNote(decision === "aprobada" ? approveHint : "");
    setOpen(decision);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(() => formAction(new FormData(event.currentTarget)));
  };

  /** Contenido común de ambos diálogos: el formulario con el comentario. */
  const form = (decision: "aprobada" | "rechazada") => (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={requestId} />
      <input type="hidden" name="decision" value={decision} />

      {decision === "rechazada" && (
        <div className="flex flex-col gap-2">
          <span className="text-xs text-muted-foreground">Motivos frecuentes</span>
          <div className="flex flex-wrap gap-2">
            {REJECT_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => setNote(reason)}
                className="rounded-sm border px-3 py-1 text-left text-xs transition-colors hover:bg-muted"
              >
                {reason.split(".")[0]}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor={`note-${decision}`}>
          {decision === "rechazada"
            ? "Motivo del rechazo"
            : answerRequired
              ? "Respuesta para el alumno"
              : "Comentario para el alumno (opcional)"}
        </Label>
        <Textarea
          id={`note-${decision}`}
          name="note"
          rows={4}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-invalid={!!state.fieldErrors?.note}
        />
        <FieldError messages={state.fieldErrors?.note} />
      </div>

      <DialogFooter>
        <DialogClose render={<Button variant="outline" type="button" />}>Volver</DialogClose>
        <Button type="submit" variant={decision === "aprobada" ? "default" : "destructive"} disabled={isPending}>
          {isPending && <Loader2 className="animate-spin" />}
          {decision === "aprobada" ? "Aprobar solicitud" : "Rechazar solicitud"}
        </Button>
      </DialogFooter>
    </form>
  );

  return (
    <div className="flex flex-wrap gap-2">
      {/* --- Aprobar --- */}
      <Dialog open={open === "aprobada"} onOpenChange={(o) => (o ? openDialog("aprobada") : setOpen(null))}>
        <DialogTrigger render={<Button disabled={!canApprove} />}>
          <CheckCircle2 /> Aprobar
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprobar {requestId}</DialogTitle>
            <DialogDescription>{effect ?? "El alumno verá la solicitud como aprobada junto con tu comentario."}</DialogDescription>
          </DialogHeader>
          {form("aprobada")}
        </DialogContent>
      </Dialog>

      {/* --- Rechazar --- */}
      <Dialog open={open === "rechazada"} onOpenChange={(o) => (o ? openDialog("rechazada") : setOpen(null))}>
        <DialogTrigger render={<Button variant="destructive" />}>
          <XCircle /> Rechazar
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rechazar {requestId}</DialogTitle>
            <DialogDescription>El alumno verá el motivo en el seguimiento de su solicitud.</DialogDescription>
          </DialogHeader>
          {form("rechazada")}
        </DialogContent>
      </Dialog>
    </div>
  );
}
