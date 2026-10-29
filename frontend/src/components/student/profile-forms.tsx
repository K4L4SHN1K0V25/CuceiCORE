"use client";

/**
 * Formularios de "Mi perfil" (como "Actualizar tu CLAVE y datos de contacto"
 * de SIATCE):
 *  - `ContactForm`: correo alterno y teléfonos; el correo institucional se
 *    muestra pero no se edita.
 *  - `PasswordForm`: contraseña actual, nueva y confirmación. Al guardar se
 *    cierran las sesiones abiertas en otros equipos.
 * Ambos confirman con un toast; la contraseña limpia sus campos al guardarse.
 */
import { useActionState, useEffect, useRef, useTransition } from "react";
import { KeyRound, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changePassword, updateContact, type ActionState } from "@/lib/actions/student";
import type { ContactInfo } from "@/services/student";

const INITIAL: ActionState = {};

/** Muestra el resultado de una acción como toast. */
function useResultToast(state: ActionState, onOk?: () => void) {
  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Cambios guardados.");
      onOk?.();
    } else if (state.error) {
      toast.error(state.error);
    }
    // `onOk` cambia en cada render; solo importa reaccionar a un estado nuevo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
}

/** Correo alterno y teléfonos de contacto. */
export function ContactForm({ contact }: { contact: ContactInfo }) {
  const [state, formAction, isPending] = useActionState(updateContact, INITIAL);
  const [, startTransition] = useTransition();
  useResultToast(state);
  const err = (field: string) => state.fieldErrors?.[field];

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(() => formAction(new FormData(event.currentTarget)));
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Correo institucional</Label>
        <Input id="email" value={contact.email} readOnly disabled />
        <p className="text-xs text-muted-foreground">Lo administra Control Escolar; ahí te llegan los avisos de tus trámites.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="altEmail">Correo alterno</Label>
        <Input id="altEmail" name="altEmail" type="email" defaultValue={contact.altEmail} maxLength={254} placeholder="nombre@gmail.com" aria-invalid={!!err("altEmail")} />
        <FieldError messages={err("altEmail")} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="homePhone">Teléfono de casa</Label>
          <Input id="homePhone" name="homePhone" type="tel" inputMode="numeric" defaultValue={contact.homePhone} maxLength={15} placeholder="10 dígitos" aria-invalid={!!err("homePhone")} />
          <FieldError messages={err("homePhone")} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="mobilePhone">Teléfono móvil</Label>
          <Input id="mobilePhone" name="mobilePhone" type="tel" inputMode="numeric" defaultValue={contact.mobilePhone} maxLength={15} placeholder="10 dígitos" aria-invalid={!!err("mobilePhone")} />
          <FieldError messages={err("mobilePhone")} />
        </div>
      </div>
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? <Loader2 className="animate-spin" /> : <Save />}
        Actualizar datos
      </Button>
    </form>
  );
}

/** Cambio de contraseña. */
export function PasswordForm() {
  const [state, formAction, isPending] = useActionState(changePassword, INITIAL);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  useResultToast(state, () => formRef.current?.reset());
  const err = (field: string) => state.fieldErrors?.[field];

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(() => formAction(new FormData(event.currentTarget)));
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-4">
      {[
        ["currentPassword", "Contraseña actual", "current-password"],
        ["newPassword", "Contraseña nueva", "new-password"],
        ["confirmPassword", "Repite la contraseña nueva", "new-password"],
      ].map(([name, label, autoComplete]) => (
        <div key={name} className="flex flex-col gap-2">
          <Label htmlFor={name}>{label}</Label>
          <Input id={name} name={name} type="password" autoComplete={autoComplete} maxLength={128} required aria-invalid={!!err(name)} />
          <FieldError messages={err(name)} />
        </div>
      ))}
      <p className="text-xs text-muted-foreground">Usa al menos 8 caracteres con letras y números.</p>
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? <Loader2 className="animate-spin" /> : <KeyRound />}
        Actualizar contraseña
      </Button>
    </form>
  );
}
