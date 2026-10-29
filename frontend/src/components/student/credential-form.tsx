"use client";

/**
 * "Sube tu firma y foto" (SIATCE): foto, firma e identificación para la
 * credencial de alumno. Muestra una vista previa de cada imagen elegida para
 * que el alumno compruebe que se ve bien antes de enviarla.
 *
 * Envía a la Server Action `createCredential`, que revisa formato y tamaño y,
 * si todo es correcto, redirige al detalle de la solicitud creada.
 */
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { FileText, Loader2, Send, TriangleAlert } from "lucide-react";

import { FieldError } from "@/components/shared/field-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CREDENTIAL_FILES } from "@/config/request-types";
import { createCredential, type ActionState } from "@/lib/actions/student";

const INITIAL: ActionState = {};
type CredentialField = keyof typeof CREDENTIAL_FILES;

/** Formulario con los tres archivos y su vista previa. */
export function CredentialForm() {
  const [state, formAction, isPending] = useActionState(createCredential, INITIAL);
  const [, startTransition] = useTransition();
  // Archivo elegido en cada campo y la URL temporal de su vista previa (solo imágenes).
  const [chosen, setChosen] = useState<Partial<Record<CredentialField, { file: File; url?: string }>>>({});
  // Copia para liberar las URLs al salir de la página (el efecto no ve el estado más reciente).
  const latest = useRef(chosen);
  useEffect(() => () => Object.values(latest.current).forEach((c) => c?.url && URL.revokeObjectURL(c.url)), []);

  /** Cambia el archivo de un campo liberando la vista previa anterior. */
  const choose = (field: CredentialField, file: File | undefined) => {
    const old = chosen[field]?.url;
    if (old) URL.revokeObjectURL(old);
    const next = { ...chosen };
    if (file) next[field] = { file, url: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined };
    else delete next[field];
    latest.current = next;
    setChosen(next);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      {state.error && (
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {(Object.keys(CREDENTIAL_FILES) as CredentialField[]).map((field) => {
          const { label, hint, accept } = CREDENTIAL_FILES[field];
          const file = chosen[field]?.file;
          const preview = chosen[field]?.url;
          return (
            <div key={field} className="flex flex-col gap-2">
              <Label htmlFor={field}>{label}</Label>
              {/* Vista previa (o el nombre del PDF elegido) */}
              <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border bg-muted/40 text-xs text-muted-foreground">
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element -- URL temporal del navegador, no optimizable por next/image
                  <img src={preview} alt={`Vista previa de ${label.toLowerCase()}`} className="size-full object-contain" />
                ) : file ? (
                  <span className="flex items-center gap-1 px-2 [overflow-wrap:anywhere]">
                    <FileText className="size-4 shrink-0" aria-hidden /> {file.name}
                  </span>
                ) : (
                  "Sin archivo"
                )}
              </div>
              <Input
                id={field}
                name={field}
                type="file"
                accept={accept.join(",")}
                aria-invalid={!!state.fieldErrors?.[field]}
                onChange={(e) => choose(field, e.target.files?.[0])}
              />
              <p className="text-xs text-muted-foreground">{hint}</p>
              <FieldError messages={state.fieldErrors?.[field]} />
            </div>
          );
        })}
      </div>

      <Button type="submit" size="lg" disabled={isPending} className="self-start">
        {isPending ? <Loader2 className="animate-spin" /> : <Send />}
        Enviar documentos
      </Button>
    </form>
  );
}
