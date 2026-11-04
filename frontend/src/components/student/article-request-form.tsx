"use client";

/**
 * Escrito de una solicitud por artículo 33, 34 o 35. Las materias adeudadas no
 * se capturan: la API las toma del kardex. Envía a `createRequest`, que
 * redirige al detalle de la solicitud creada.
 */
import { useActionState, useTransition } from "react";
import { Loader2, Send, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createRequest, type ActionState } from "@/lib/actions/student";
import type { ArticleType } from "@/types/requests";

const INITIAL: ActionState = {};

export function ArticleRequestForm({ type, placeholder }: { type: ArticleType; placeholder: string }) {
  const [state, formAction, isPending] = useActionState(createRequest, INITIAL);
  const [, startTransition] = useTransition();
  const error = state.fieldErrors?.message?.[0];

  /** `onSubmit` + transición: con `action`, React borraría el escrito si hay errores. */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <input type="hidden" name="type" value={type} />
      {state.error && !error && (
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`message-${type}`}>Tu escrito</Label>
        <Textarea id={`message-${type}`} name="message" rows={5} maxLength={2000} placeholder={placeholder} aria-invalid={!!error} />
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />} Enviar solicitud
      </Button>
    </form>
  );
}
