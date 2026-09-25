"use client";

/**
 * Caja para agregar una nota de seguimiento a la bitácora de un caso.
 * Usa la Server Action `addCaseNote`; al guardar se limpia la caja y se
 * confirma con un toast. Si el caso estaba "abierto", el servidor lo pasa a
 * "en seguimiento".
 */
import { useActionState, useEffect, useRef, useTransition } from "react";
import { Loader2, MessageSquarePlus } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { addCaseNote } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/student";

const INITIAL: ActionState = {};

/** Formulario de una sola caja de texto. */
export function CaseNoteComposer({ caseId }: { caseId: string }) {
  const [state, formAction, isPending] = useActionState(addCaseNote, INITIAL);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Nota agregada.");
      formRef.current?.reset();
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(() => formAction(new FormData(event.currentTarget)));
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={caseId} />
      <Textarea
        name="body"
        rows={3}
        maxLength={1000}
        placeholder="Registra una llamada, un acuerdo, un documento recibido…"
        aria-label="Nueva nota de seguimiento"
        aria-invalid={!!state.fieldErrors?.body}
      />
      <FieldError messages={state.fieldErrors?.body} />
      <Button type="submit" className="w-fit self-end" disabled={isPending}>
        {isPending ? <Loader2 className="animate-spin" /> : <MessageSquarePlus />}
        Agregar nota
      </Button>
    </form>
  );
}
