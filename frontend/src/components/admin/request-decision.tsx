"use client";

/**
 * Panel de detalle de una solicitud con su decisión (igual al mockup
 * "Solicitudes"):
 *  - Barra superior translúcida con "Tomar" (si nadie la ha tomado),
 *    "Rechazar" (tinte rojo) y "Aprobar" (verde).
 *  - El contenido de la solicitud (llega del servidor como `children`).
 *  - Al pie, "Respuesta para el alumno": en aclaraciones y credenciales es
 *    obligatoria al aprobar; al rechazar es el motivo (obligatorio) y se
 *    ofrecen motivos frecuentes que rellenan la caja.
 * Aprobar y rechazar no se pueden deshacer: antes de enviar se confirma en
 * una alerta (estilo iOS) que resume el efecto. Envía a la Server Action
 * `resolveRequest`; "Tomar" usa `takeRequest`.
 */
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Hand, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { resolveRequest, takeRequest } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/student";
import { safeAction } from "@/lib/safe-action";
import { cn } from "@/lib/utils";

const INITIAL: ActionState = {};

/** Motivos de rechazo frecuentes (se pueden editar después de elegirlos). */
const REJECT_REASONS = [
  "Tienes un adeudo pendiente. Regulariza tu situación y vuelve a solicitar.",
  "La información de la solicitud está incompleta. Revisa los datos y envía una nueva solicitud.",
  "El grupo solicitado ya no tiene cupo. Elige otro grupo en una nueva solicitud.",
  "El periodo para este movimiento ya concluyó según el calendario escolar.",
];

interface RequestDecisionProps {
  requestId: string;
  /** La solicitud sigue activa (enviada o en revisión). */
  active: boolean;
  /** Enviada y sin tomar: se ofrece "Tomar". */
  canTake: boolean;
  /** Texto sugerido para la respuesta al aprobar. */
  approveHint: string;
  /** Efecto de aprobar (altas y bajas). */
  effect?: string;
  /** `false` cuando el alta o la baja ya no se puede aplicar. */
  canApprove: boolean;
  /** La respuesta es obligatoria al aprobar (aclaraciones, artículos y credenciales). */
  answerRequired: boolean;
  /** Botón para volver a la bandeja (solo móvil). */
  back?: React.ReactNode;
  children: React.ReactNode;
}

/** Botón de la barra (34px, radio 9px, como en el mockup). */
const BAR_BUTTON = "st-press inline-flex h-[34px] items-center gap-1.5 rounded-[9px] px-3.5 text-sm font-semibold disabled:opacity-50";

export function RequestDecision({ requestId, active, canTake, approveHint, effect, canApprove, answerRequired, back, children }: RequestDecisionProps) {
  const [state, formAction, isPending] = useActionState(resolveRequest, INITIAL);
  const [isTaking, startTake] = useTransition();
  const [, startTransition] = useTransition();
  const [note, setNote] = useState(approveHint);
  const [confirm, setConfirm] = useState<"aprobada" | "rechazada" | null>(null);
  // Respuesta de la acción vigente al abrir la alerta: si llega una nueva con éxito, la alerta se cierra
  const [openedWith, setOpenedWith] = useState<ActionState>(INITIAL);
  const dialogOpen = confirm !== null && !(state.ok && state !== openedWith);
  const [localError, setLocalError] = useState<string | null>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);

  // Resultado de la acción: aviso (la alerta se cierra sola, ver `dialogOpen`)
  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Solicitud resuelta.");
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  /** Antes de confirmar: valida que haya texto donde es obligatorio. */
  const ask = (decision: "aprobada" | "rechazada") => {
    const empty = note.trim() === "";
    if (decision === "rechazada" && (empty || note === approveHint)) {
      setNote(note === approveHint ? "" : note);
      setLocalError("Escribe el motivo del rechazo o elige uno frecuente.");
      noteRef.current?.focus();
      return;
    }
    if (decision === "aprobada" && answerRequired && empty) {
      setLocalError("Escribe la respuesta para el alumno antes de aprobar.");
      noteRef.current?.focus();
      return;
    }
    setLocalError(null);
    setOpenedWith(state);
    setConfirm(decision);
  };

  /** Envía la decisión confirmada. */
  const submit = () => {
    if (!confirm) return;
    const data = new FormData();
    data.set("id", requestId);
    data.set("decision", confirm);
    data.set("note", note);
    startTransition(() => formAction(data));
  };

  const take = () =>
    startTake(async () => {
      const result = await safeAction(() => takeRequest(requestId));
      if (result.ok) toast.success(result.message ?? "Solicitud en revisión.");
      else if (result.error) toast.error(result.error);
    });

  const error = localError ?? state.fieldErrors?.note?.[0];

  return (
    <div className="flex min-h-full flex-col">
      {/* --- Barra de acciones --- */}
      <div className="st-material sticky top-0 z-10 flex h-14 items-center gap-2 border-b border-border bg-[var(--st-bar)] px-4 sm:px-6">
        {back}
        <div className="ml-auto flex items-center gap-2">
          {active && canTake && (
            <button type="button" onClick={take} disabled={isTaking} className={cn(BAR_BUTTON, "bg-foreground/[0.07] text-foreground")}>
              {isTaking ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Hand className="size-4" aria-hidden />} Tomar
            </button>
          )}
          {active && (
            <>
              <button type="button" onClick={() => ask("rechazada")} className={cn(BAR_BUTTON, "bg-[#b3261e]/10 text-[#9a2019] dark:text-red-300")}>
                Rechazar
              </button>
              <button type="button" onClick={() => ask("aprobada")} disabled={!canApprove} className={cn(BAR_BUTTON, "bg-[#1e7b4f] px-4 text-white")}>
                Aprobar
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-[18px] px-4 py-[22px] sm:px-7">
        {children}

        {/* --- Respuesta para el alumno --- */}
        {active && (
          <div className="st-rise flex flex-col gap-1.5">
            <label htmlFor="respuesta" className="text-[13px] font-semibold">
              Respuesta para el alumno{answerRequired ? "" : " (opcional al aprobar)"}
            </label>
            <textarea
              ref={noteRef}
              id="respuesta"
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setLocalError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby="respuesta-ayuda"
              className="resize-none rounded-xl border-0 bg-card px-3.5 py-3 text-sm shadow-[0_0_0_0.5px_rgb(15_27_51/14%)] outline-none focus-visible:shadow-[0_0_0_1.5px_var(--ring),0_0_0_4px_color-mix(in_srgb,var(--ring)_18%,transparent)] aria-invalid:shadow-[0_0_0_1.5px_var(--destructive)] dark:shadow-[0_0_0_0.5px_rgb(255_255_255/14%)]"
            />
            {error ? (
              <p id="respuesta-ayuda" className="text-xs text-destructive">
                {error}
              </p>
            ) : (
              <p id="respuesta-ayuda" className="text-xs text-muted-foreground">
                {effect ?? "Al aprobar, el alumno recibe esta respuesta; si es constancia o kardex, se genera el PDF con sello."}
              </p>
            )}
            {/* Motivos frecuentes de rechazo: rellenan la caja */}
            <div className="mt-1 flex flex-wrap gap-1.5">
              {REJECT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => {
                    setNote(reason);
                    setLocalError(null);
                  }}
                  className="st-press rounded-full bg-foreground/[0.06] px-3 py-1 text-xs text-foreground/80 hover:bg-foreground/[0.1]"
                >
                  {reason.split(".")[0]}
                </button>
              ))}
            </div>
            {!canApprove && <p className="text-xs text-destructive">El movimiento ya no se puede aplicar; solo es posible rechazarlo.</p>}
          </div>
        )}
      </div>

      {/* --- Confirmación (alerta estilo iOS) --- */}
      <Dialog open={dialogOpen} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent showCloseButton={false} className="max-w-[300px] gap-0 overflow-hidden rounded-[18px] p-0 text-center">
          <div className="flex flex-col gap-1.5 px-5 pt-5 pb-4">
            <DialogTitle className="text-[17px] font-semibold">
              {confirm === "aprobada" ? "¿Aprobar" : "¿Rechazar"} {requestId}?
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-snug">
              {confirm === "aprobada" ? effect ?? "El alumno verá la solicitud aprobada con tu respuesta." : "El alumno verá el motivo en el seguimiento de su solicitud."}
            </DialogDescription>
          </div>
          <div className="grid grid-cols-2 border-t border-border">
            <DialogClose className="h-11 border-r border-border text-[17px] text-primary hover:bg-foreground/[0.04]">Cancelar</DialogClose>
            <button
              type="button"
              onClick={submit}
              disabled={isPending}
              className={cn("flex h-11 items-center justify-center gap-1.5 text-[17px] font-semibold hover:bg-foreground/[0.04]", confirm === "aprobada" ? "text-[#1e7b4f] dark:text-emerald-400" : "text-destructive")}
            >
              {isPending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {confirm === "aprobada" ? "Aprobar" : "Rechazar"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
