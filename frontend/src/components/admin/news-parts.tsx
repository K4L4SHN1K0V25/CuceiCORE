"use client";

/**
 * Piezas interactivas de las noticias del login:
 *  - `NewsForm`: publica una noticia nueva.
 *  - `NewsRowActions`: ocultarla o volver a publicarla, y borrarla con confirmación.
 */
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createNews, deleteNews, setNewsPublished } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/student";
import { safeAction } from "@/lib/safe-action";

const INITIAL: ActionState = {};

/** Formulario de una noticia; se vacía al publicarla. */
export function NewsForm() {
  const [state, formAction, isPending] = useActionState(createNews, INITIAL);
  const form = useRef<HTMLFormElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Listo.");
      form.current?.reset();
    } else if (state.error) toast.error(state.error);
  }, [state]);

  return (
    <form ref={form} action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="section">Sección</Label>
          <Input id="section" name="section" maxLength={40} placeholder="Becas" aria-invalid={!!errors.section} />
          <FieldError messages={errors.section} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="title">Título</Label>
          <Input id="title" name="title" maxLength={120} aria-invalid={!!errors.title} />
          <FieldError messages={errors.title} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="summary">Resumen</Label>
        <Textarea id="summary" name="summary" rows={2} maxLength={300} aria-invalid={!!errors.summary} />
        <FieldError messages={errors.summary} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="href">Enlace a la nota completa</Label>
        <Input id="href" name="href" type="url" maxLength={300} placeholder="https://www.udg.mx/es/noticias" aria-invalid={!!errors.href} />
        <FieldError messages={errors.href} />
      </div>
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />} Publicar
      </Button>
    </form>
  );
}

/** Ocultar o publicar, y borrar con confirmación. */
export function NewsRowActions({ id, title, published }: { id: string; title: string; published: boolean }) {
  const [open, setOpen] = useState(false);
  const [isPending, start] = useTransition();

  /** Ejecuta una acción y avisa el resultado. */
  const run = (action: () => Promise<ActionState>) =>
    start(async () => {
      const result = await safeAction(() => action());
      if (result.ok) {
        toast.success(result.message ?? "Listo.");
        setOpen(false);
      } else if (result.error) toast.error(result.error);
    });

  return (
    <div className="flex shrink-0 gap-1.5">
      <Button size="sm" variant="outline" disabled={isPending} onClick={() => run(() => setNewsPublished(id, !published))}>
        {published ? "Ocultar" : "Publicar"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button size="sm" variant="outline" aria-label={`Borrar ${title}`} />}>
          <Trash2 aria-hidden />
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Borrar esta noticia?</DialogTitle>
            <DialogDescription>“{title}” dejará de aparecer en el inicio de sesión. Esto no se puede deshacer.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>
            <Button onClick={() => run(() => deleteNews(id))} disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" aria-hidden />} Borrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
