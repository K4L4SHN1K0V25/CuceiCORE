"use client";

/**
 * Redactar un correo: destinatarios de 1 a N (buscador por nombre o código con
 * pastillas para quitar), asunto, mensaje y adjuntos. Al enviarse regresa a la
 * carpeta de enviados.
 */
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, X } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_SUBMISSION_BYTES, MAX_SUBMISSION_FILES } from "@/config/lms";
import type { ActionState } from "@/lib/actions/student";
import { sendMail } from "@/lib/actions/mail";
import type { MailPerson } from "@/types/mail";
import type { Role } from "@/types/roles";

const INITIAL: ActionState = {};
/** Máximo de sugerencias visibles en el buscador. */
const MAX_MATCHES = 6;

/** Texto en minúsculas y sin acentos, para buscar "Jose" y encontrar "José". */
const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

interface MailComposeFormProps {
  role: Role;
  people: MailPerson[];
  /** Destinatario ya elegido (responder o "Escribir correo" al tutor). */
  initialTo: MailPerson[];
  initialSubject: string;
}

export function MailComposeForm({ role, people, initialTo, initialSubject }: MailComposeFormProps) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(sendMail, INITIAL);
  const [, startTransition] = useTransition();
  const [selected, setSelected] = useState(initialTo);
  const [query, setQuery] = useState("");
  const err = (field: string) => state.fieldErrors?.[field];

  useEffect(() => {
    if (state.ok) {
      toast.success("Correo enviado.");
      router.push(`/${role}/correo?carpeta=enviados`);
    } else if (state.error) {
      toast.error(state.error);
    }
  }, [state, role, router]);

  const needle = normalize(query.trim());
  const matches = needle
    ? people.filter((p) => !selected.some((s) => s.code === p.code) && normalize(`${p.name} ${p.code}`).includes(needle)).slice(0, MAX_MATCHES)
    : [];

  /** Revisa los adjuntos antes de enviar: arriba de 6 MB la Server Action fallaría sin un mensaje claro. */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const files = data.getAll("files") as File[];
    if (files.length > MAX_SUBMISSION_FILES) return void toast.error(`Puedes adjuntar como máximo ${MAX_SUBMISSION_FILES} archivos.`);
    if (files.reduce((sum, f) => sum + f.size, 0) > MAX_SUBMISSION_BYTES) return void toast.error("El tamaño total de los archivos no puede superar 5 MB.");
    startTransition(() => formAction(data));
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="mail-to">Para</Label>
        {selected.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {selected.map((p) => (
              <li key={p.code} className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary/10 py-0.5 pr-1 pl-3 text-[13px] font-medium text-primary">
                <span className="truncate">{p.name}</span>
                <button type="button" aria-label={`Quitar a ${p.name}`} onClick={() => setSelected(selected.filter((s) => s.code !== p.code))} className="tap-target rounded-full p-1 hover:bg-primary/15">
                  <X className="size-3.5" aria-hidden />
                </button>
                <input type="hidden" name="to" value={p.code} />
              </li>
            ))}
          </ul>
        )}
        <Input id="mail-to" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Busca por nombre o código" autoComplete="off" aria-invalid={!!err("to")}
          // Enter en el buscador elige la primera sugerencia en lugar de enviar el correo.
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (matches[0]) {
              setSelected([...selected, matches[0]]);
              setQuery("");
            }
          }}
        />
        {needle && (
          <ul className="st-surface divide-y divide-border overflow-hidden">
            {matches.length === 0 && <li className="px-3 py-2 text-[13px] text-muted-foreground">Sin resultados.</li>}
            {matches.map((p) => (
              <li key={p.code}>
                <button type="button" onClick={() => { setSelected([...selected, p]); setQuery(""); }} className="flex w-full flex-col px-3 py-2 text-left hover:bg-foreground/[0.04] focus-visible:bg-foreground/[0.05] focus-visible:outline-none">
                  <span className="text-[13px] font-medium">{p.name}</span>
                  <span className="truncate text-xs text-muted-foreground tabular-nums">{p.code} · {p.email}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <FieldError messages={err("to")} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="mail-subject">Asunto</Label>
        <Input id="mail-subject" name="subject" defaultValue={initialSubject} maxLength={120} aria-invalid={!!err("subject")} />
        <FieldError messages={err("subject")} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="mail-body">Mensaje</Label>
        <Textarea id="mail-body" name="body" rows={8} maxLength={5000} aria-invalid={!!err("body")} />
        <FieldError messages={err("body")} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="mail-files">Adjuntos (opcional, hasta 5 archivos y 5 MB en total)</Label>
        <Input id="mail-files" name="files" type="file" multiple aria-invalid={!!err("files")} />
        <FieldError messages={err("files")} />
      </div>
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? <Loader2 className="animate-spin" /> : <Send />}
        Enviar
      </Button>
    </form>
  );
}
