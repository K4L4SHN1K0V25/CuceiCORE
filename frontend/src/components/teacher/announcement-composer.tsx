"use client";

/**
 * Piezas del tablón de una clase en el portal del profesor:
 *  - `AnnouncementComposer`: caja para escribir y publicar un aviso.
 *  - `DeleteAnnouncementButton`: botón para borrar un aviso publicado.
 * Ambos usan Server Actions de `lib/actions/teacher.ts` y confirman con toasts.
 */
import { useActionState, useEffect, useRef, useTransition } from "react";
import { Loader2, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { ActionState } from "@/lib/actions/student";
import { deleteAnnouncement, postAnnouncement } from "@/lib/actions/teacher";
import { safeAction } from "@/lib/safe-action";

const INITIAL: ActionState = {};

/** Caja para publicar un aviso en el tablón. */
export function AnnouncementComposer({ classId }: { classId: string }) {
  const [state, formAction, isPending] = useActionState(postAnnouncement, INITIAL);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  // Al publicar se limpia la caja; los errores se notifican.
  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Aviso publicado.");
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
      <input type="hidden" name="classId" value={classId} />
      <Textarea
        name="body"
        rows={3}
        maxLength={2000}
        placeholder="Anuncia algo a tu clase…"
        aria-label="Nuevo aviso"
        aria-invalid={!!state.fieldErrors?.body}
      />
      <FieldError messages={state.fieldErrors?.body} />
      <Button type="submit" className="w-fit self-end" disabled={isPending}>
        {isPending ? <Loader2 className="animate-spin" /> : <Send />}
        Publicar
      </Button>
    </form>
  );
}

/** Botón (ícono) para eliminar un aviso. */
export function DeleteAnnouncementButton({ classId, announcementId }: { classId: string; announcementId: string }) {
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    startTransition(async () => {
      const result = await safeAction(() => deleteAnnouncement(classId, announcementId));
      if (result.ok) toast.success("Aviso eliminado.");
      else if (result.error) toast.error(result.error);
    });
  };

  return (
    <Button variant="ghost" size="icon-sm" aria-label="Eliminar aviso" onClick={handleClick} disabled={isPending}>
      {isPending ? <Loader2 className="animate-spin" /> : <Trash2 />}
    </Button>
  );
}
