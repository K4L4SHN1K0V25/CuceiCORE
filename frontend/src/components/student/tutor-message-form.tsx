"use client";

/**
 * "Interactúa con tu tutor": el alumno elige un tema de tutoría, escribe un
 * asunto y su mensaje. La Server Action `sendTutorMessage` lo registra como
 * caso de tutorías; al enviarse se limpia el formulario y se confirma con un
 * toast (la lista de mensajes de la página se actualiza sola).
 */
import { useActionState, useEffect, useRef, useTransition } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { sendTutorMessage, type ActionState } from "@/lib/actions/student";

const INITIAL: ActionState = {};

/** Formulario del mensaje con los temas de tutoría disponibles. */
export function TutorMessageForm({ topics }: { topics: string[] }) {
  const [state, formAction, isPending] = useActionState(sendTutorMessage, INITIAL);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const err = (field: string) => state.fieldErrors?.[field];

  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Mensaje enviado.");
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
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="topic">Tema</Label>
        <NativeSelect id="topic" name="topic" defaultValue="" className="w-full" aria-invalid={!!err("topic")}>
          <NativeSelectOption value="" disabled>
            Selecciona un tema
          </NativeSelectOption>
          {topics.map((t) => (
            <NativeSelectOption key={t} value={t}>
              {t}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldError messages={err("topic")} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="title">Asunto</Label>
        <Input id="title" name="title" maxLength={120} placeholder="P. ej. Dudas sobre mi carga académica" aria-invalid={!!err("title")} />
        <FieldError messages={err("title")} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="description">Mensaje</Label>
        <Textarea id="description" name="description" rows={5} maxLength={2000} placeholder="Cuéntale a tu tutor en qué necesitas apoyo." aria-invalid={!!err("description")} />
        <FieldError messages={err("description")} />
      </div>
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? <Loader2 className="animate-spin" /> : <Send />}
        Enviar mensaje
      </Button>
    </form>
  );
}
