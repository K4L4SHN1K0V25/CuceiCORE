"use client";

/**
 * Botones de un grupo asignado al profesor:
 *  - "Aceptar": acepta el grupo con su horario (retira una propuesta pendiente).
 *  - "Proponer horario": abre una hoja con el editor de horario (inicia con
 *    el horario actual) y el motivo; Control Escolar la acepta o la rechaza.
 *  - "Crear tablón": solo cuando el grupo está aceptado y ya cerró el registro.
 */
import { useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { CalendarClock, Check, Loader2, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { SessionsEditor } from "@/components/shared/sessions-editor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActionState } from "@/lib/actions/student";
import { acceptAssignment, proposeSchedule } from "@/lib/actions/teacher";
import { safeAction } from "@/lib/safe-action";
import type { ClassSession } from "@/types/academic";
import type { AssignmentStatus } from "@/types/offer";

interface AssignmentActionsProps {
  groupId: string;
  title: string;
  status: AssignmentStatus;
  sessions: ClassSession[];
  /** El grupo ya tiene tablón. */
  lmsOpen: boolean;
  /** Por qué todavía no se pueden crear tableros (`null` = ya se puede). */
  boardBlocker: string | null;
}

const INITIAL: ActionState = {};

export function AssignmentActions({ groupId, title, status, sessions, lmsOpen, boardBlocker }: AssignmentActionsProps) {
  const [isAccepting, startAccept] = useTransition();
  const [open, setOpen] = useState(false);
  // Respuesta vigente al abrir la hoja: si llega una nueva con éxito, la hoja se cierra sola.
  const [openedWith, setOpenedWith] = useState<ActionState>(INITIAL);
  const [draft, setDraft] = useState<ClassSession[]>(sessions);
  const [state, formAction, isPending] = useActionState(proposeSchedule, INITIAL);
  const [, startTransition] = useTransition();

  const sheetOpen = open && !(state.ok && state !== openedWith);

  // Propuesta enviada: aviso (la hoja se cierra sola, ver `sheetOpen`); un error se muestra en la hoja.
  useEffect(() => {
    if (state.ok) toast.success(state.message ?? "Propuesta enviada.");
    else if (state.error && !state.fieldErrors) toast.error(state.error);
  }, [state]);

  const accept = () =>
    startAccept(async () => {
      const result = await safeAction(() => acceptAssignment(groupId));
      if (result.ok) toast.success(result.message ?? "Grupo aceptado.");
      else if (result.error) toast.error(result.error);
    });

  /** Envía la propuesta con las sesiones en JSON. */
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    data.set("groupId", groupId);
    data.set("sessions", JSON.stringify(draft));
    startTransition(() => formAction(data));
  };

  if (lmsOpen) {
    return (
      <Link href={`/profesor/clases/${groupId}`} className="st-press inline-flex h-8 items-center rounded-full bg-primary/10 px-3.5 text-[13px] font-semibold text-primary">
        Ir al aula
      </Link>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      {status !== "aceptada" && (
        <Button size="sm" onClick={accept} disabled={isAccepting} className="rounded-full">
          {isAccepting ? <Loader2 className="animate-spin" /> : <Check />} Aceptar
        </Button>
      )}
      <Button
        size="sm"
        variant="outline"
        className="rounded-full"
        onClick={() => {
          setDraft(sessions);
          setOpenedWith(state);
          setOpen(true);
        }}
      >
        <CalendarClock /> {status === "propuesta" ? "Cambiar propuesta" : "Proponer horario"}
      </Button>
      {status === "aceptada" &&
        (boardBlocker ? (
          <span className="inline-flex h-8 items-center text-[12px] text-muted-foreground">Tablón: al cerrar el registro</span>
        ) : (
          <Link href={`/profesor/clases/nueva?grupo=${groupId}`} className="st-press inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground">
            <Sparkles className="size-4" aria-hidden /> Crear tablón
          </Link>
        ))}

      {/* --- Hoja para proponer otro horario --- */}
      <Dialog open={sheetOpen} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Proponer horario</DialogTitle>
            <DialogDescription>{title}. Control Escolar revisará que no choque con tus otros grupos ni con el aula.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <SessionsEditor sessions={draft} onChange={setDraft} />
            <FieldError messages={state.fieldErrors?.sessions} />
            <div className="flex flex-col gap-2">
              <Label htmlFor={`note-${groupId}`}>Motivo</Label>
              <Textarea id={`note-${groupId}`} name="note" rows={3} maxLength={500} placeholder="Ej. los lunes temprano doy tutorías." />
              <FieldError messages={state.fieldErrors?.note} />
            </div>
            {state.error && !state.fieldErrors?.sessions && !state.fieldErrors?.note && <p className="text-sm text-destructive">{state.error}</p>}
            <div className="flex justify-end">
              <Button type="submit" disabled={isPending}>
                {isPending ? <Loader2 className="animate-spin" /> : <Send />} Enviar propuesta
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
