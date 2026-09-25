"use client";

/**
 * Panel "Gestión del caso": estado, prioridad, responsable y fecha
 * compromiso. Al elegir "Resuelto" aparece la caja de la solución, que es
 * obligatoria. Envía todo junto a la Server Action `updateCase`, que registra
 * en la bitácora cada campo que cambió.
 */
import { useActionState, useEffect, useState, useTransition } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { CASE_PRIORITY, CASE_PRIORITY_ORDER, CASE_STATUS, CASE_STATUS_ORDER } from "@/config/cases";
import { updateCase } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/student";
import type { StaffMember } from "@/services/admin";
import type { CasePriority, CaseStatus } from "@/types/cases";

const INITIAL: ActionState = {};

interface CaseManagementFormProps {
  caseId: string;
  status: CaseStatus;
  priority: CasePriority;
  assigneeCode: string | null;
  /** Fecha compromiso ya convertida a "AAAA-MM-DD" (o vacía). */
  dueDate: string;
  resolution: string | null;
  staff: StaffMember[];
}

/** Formulario compacto para la columna lateral del detalle. */
export function CaseManagementForm(props: CaseManagementFormProps) {
  const [state, formAction, isPending] = useActionState(updateCase, INITIAL);
  const [, startTransition] = useTransition();
  // El estado elegido decide si se muestra la caja de solución.
  const [status, setStatus] = useState<CaseStatus>(props.status);

  // Si el caso cambia en el servidor (p. ej. una nota lo pasó a "en seguimiento"), se sincroniza el selector.
  const [prevStatus, setPrevStatus] = useState(props.status);
  if (prevStatus !== props.status) {
    setPrevStatus(props.status);
    setStatus(props.status);
  }

  useEffect(() => {
    if (state.ok) toast.success(state.message ?? "Caso actualizado.");
    else if (state.error) toast.error(state.error);
  }, [state]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    startTransition(() => formAction(new FormData(event.currentTarget)));
  };
  const errors = state.fieldErrors ?? {};

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={props.caseId} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="status">Estado</Label>
        <NativeSelect
          id="status"
          name="status"
          value={status}
          onChange={(e) => setStatus(e.target.value as CaseStatus)}
          className="w-full"
        >
          {CASE_STATUS_ORDER.map((s) => (
            <NativeSelectOption key={s} value={s}>
              {CASE_STATUS[s].label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldError messages={errors.status} />
      </div>

      {status === "resuelto" && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="resolution">Solución</Label>
          <Textarea
            id="resolution"
            name="resolution"
            rows={4}
            maxLength={1000}
            defaultValue={props.resolution ?? ""}
            placeholder="Qué se hizo y con qué resultado."
            aria-invalid={!!errors.resolution}
          />
          <FieldError messages={errors.resolution} />
        </div>
      )}
      {/* Si no se resuelve, se envía vacía para que la validación sea uniforme */}
      {status !== "resuelto" && <input type="hidden" name="resolution" value="" />}

      <div className="flex flex-col gap-2">
        <Label htmlFor="priority">Prioridad</Label>
        <NativeSelect id="priority" name="priority" defaultValue={props.priority} key={props.priority} className="w-full">
          {CASE_PRIORITY_ORDER.map((p) => (
            <NativeSelectOption key={p} value={p}>
              {CASE_PRIORITY[p].label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="assigneeCode">Responsable</Label>
        <NativeSelect
          id="assigneeCode"
          name="assigneeCode"
          defaultValue={props.assigneeCode ?? ""}
          key={props.assigneeCode ?? "none"}
          className="w-full"
        >
          <NativeSelectOption value="">Sin asignar</NativeSelectOption>
          {props.staff.map((s) => (
            <NativeSelectOption key={s.code} value={s.code}>
              {s.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldError messages={errors.assigneeCode} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="dueAt">Fecha compromiso</Label>
        <Input id="dueAt" name="dueAt" type="date" defaultValue={props.dueDate} key={props.dueDate} />
        <FieldError messages={errors.dueAt} />
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? <Loader2 className="animate-spin" /> : <Save />}
        Guardar cambios
      </Button>
    </form>
  );
}
