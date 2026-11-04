"use client";

/**
 * Piezas interactivas de la oferta y el registro del administrativo:
 *  - `ProposalDecision`: aceptar o rechazar (con motivo) una propuesta de horario.
 *  - `DeleteGroupButton`: borra un grupo sin alumnos (con confirmación).
 *  - `WindowActions`: cerrar ahora un periodo abierto o borrar uno programado.
 *  - `WindowForm`: programa o edita un periodo con los lugares que libera.
 *  - `TurnsForm`: genera los turnos (promedio y rifa).
 */
import { useActionState, useEffect, useMemo, useState, useTransition } from "react";
import { Dices, Loader2, Lock, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { closeWindow, deleteGroup, deleteWindow, generateTurns, resolveProposal, saveWindow } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/student";
import { safeAction } from "@/lib/safe-action";
import { formatSessions, toDateTimeLocal } from "@/lib/format";
import type { AdminGroupView, RegistrationWindowView } from "@/types/offer";

const INITIAL: ActionState = {};

/** Muestra el resultado de una acción en un toast. */
function useResultToast(state: ActionState) {
  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
    else if (state.error) toast.error(state.error);
  }, [state]);
}

/**
 * Botón que pide confirmación en un diálogo (como "Eliminar actividad") y
 * después ejecuta la acción, avisando el resultado.
 */
function ConfirmButton({
  label,
  icon,
  title,
  description,
  confirmLabel,
  action,
  disabled,
  className,
  size = "default",
}: {
  label: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  confirmLabel: string;
  action: () => Promise<ActionState>;
  disabled?: boolean;
  className?: string;
  size?: "default" | "sm";
}) {
  const [open, setOpen] = useState(false);
  const [isPending, start] = useTransition();
  const confirm = () =>
    start(async () => {
      const result = await safeAction(() => action());
      if (result.ok) {
        toast.success(result.message ?? "Listo.");
        setOpen(false);
      } else if (result.error) toast.error(result.error);
    });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger disabled={disabled} render={<Button variant="outline" size={size} className={className} />}>
        {icon} {label}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>
          <Button variant="destructive" onClick={confirm} disabled={isPending}>
            {isPending && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================ Propuestas

export function ProposalDecision({ groupId }: { groupId: string }) {
  const [state, formAction, isPending] = useActionState(resolveProposal, INITIAL);
  useResultToast(state);
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="groupId" value={groupId} />
      <Label htmlFor={`response-${groupId}`} className="text-[13px]">
        Respuesta para el profesor (obligatoria al rechazar)
      </Label>
      <Textarea id={`response-${groupId}`} name="response" rows={2} maxLength={500} aria-invalid={state.fieldErrors?.response ? true : undefined} />
      <FieldError messages={state.fieldErrors?.response} />
      <div className="flex justify-end gap-2">
        <Button type="submit" name="decision" value="rechazada" variant="outline" size="sm" disabled={isPending} className="text-destructive">
          Rechazar
        </Button>
        <Button type="submit" name="decision" value="aceptada" size="sm" disabled={isPending} className="bg-[#1e7b4f] text-white hover:bg-[#1e7b4f]/90">
          {isPending && <Loader2 className="animate-spin" />} Aceptar horario
        </Button>
      </div>
    </form>
  );
}

// ============================================================ Grupos

export function DeleteGroupButton({ groupId, disabled }: { groupId: string; disabled: boolean }) {
  return (
    <ConfirmButton
      label="Borrar grupo"
      icon={<Trash2 />}
      className="text-destructive"
      disabled={disabled}
      title={`¿Borrar el grupo NRC ${groupId}?`}
      description="Se quita de la oferta junto con sus lugares liberados. Esta acción no se puede deshacer."
      confirmLabel="Sí, borrar"
      action={() => deleteGroup(groupId)}
    />
  );
}

// ============================================================ Periodos

export function WindowActions({ window: w }: { window: RegistrationWindowView }) {
  if (w.status === "abierto") {
    return (
      <ConfirmButton
        size="sm"
        label="Cerrar ahora"
        icon={<Lock />}
        className="rounded-full"
        title={`¿Cerrar «${w.label}» ahora?`}
        description="Los alumnos ya no podrán agendar en este periodo. Si no queda otro periodo pendiente, los profesores podrán crear sus tableros."
        confirmLabel="Sí, cerrar"
        action={() => closeWindow(w.id)}
      />
    );
  }
  if (w.status === "programado") {
    return (
      <ConfirmButton
        size="sm"
        label="Borrar"
        icon={<Trash2 />}
        className="rounded-full text-destructive"
        title={`¿Borrar «${w.label}»?`}
        description="El periodo aún no abre; sus lugares dejan de estar programados."
        confirmLabel="Sí, borrar"
        action={() => deleteWindow(w.id)}
      />
    );
  }
  return null;
}

interface WindowFormProps {
  groups: AdminGroupView[];
  /** Lugares ya liberados por otros periodos, por NRC (para mostrar cuántos quedan). */
  releasedElsewhere: Record<string, number>;
  /** Periodo a editar; sin él, se programa uno nuevo. */
  edit?: RegistrationWindowView;
}

/**
 * Periodo de registro: nombre, apertura, cierre y una tabla con los grupos
 * de la oferta para indicar cuántos lugares libera de cada uno (vacío = ninguno).
 * La página le pone `key` con el número de periodos: al guardar uno nuevo se
 * vuelve a montar vacío para capturar el siguiente.
 * "Liberar todo lo restante" llena cada grupo con lo que le queda del cupo.
 */
export function WindowForm({ groups, releasedElsewhere, edit }: WindowFormProps) {
  const [state, formAction, isPending] = useActionState(saveWindow, INITIAL);
  const [, startTransition] = useTransition();
  useResultToast(state);
  const initial = useMemo(() => Object.fromEntries((edit?.releases ?? []).map((r) => [r.groupId, String(r.seats)])), [edit]);
  const [seats, setSeats] = useState<Record<string, string>>(initial);
  const [query, setQuery] = useState("");

  const left = (g: AdminGroupView) => Math.max(0, g.capacity - (releasedElsewhere[g.group.id] ?? 0));
  const q = query.trim().toLowerCase();
  const visible = groups.filter((g) => !q || `${g.course.key} ${g.course.name} ${g.group.section} ${g.group.id}`.toLowerCase().includes(q));
  const total = Object.values(seats).reduce((sum, v) => sum + (Number(v) || 0), 0);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const releases = Object.entries(seats)
      .filter(([, v]) => Number(v) > 0)
      .map(([groupId, v]) => ({ groupId, seats: Number(v) }));
    data.set("releases", JSON.stringify(releases));
    if (edit) data.set("windowId", edit.id);
    startTransition(() => formAction(data));
  };

  const errors = state.fieldErrors ?? {};
  const now = new Date();
  const defaultOpen = edit ? toDateTimeLocal(edit.opensAt) : toDateTimeLocal(new Date(now.getTime() + 3_600_000).toISOString());
  const defaultClose = edit ? toDateTimeLocal(edit.closesAt) : toDateTimeLocal(new Date(now.getTime() + 3 * 86_400_000).toISOString());

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_13rem_13rem]">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="label">Nombre</Label>
          <Input id="label" name="label" defaultValue={edit?.label ?? "Registro de materias"} maxLength={80} aria-invalid={errors.label ? true : undefined} />
          <FieldError messages={errors.label} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="opensAt">Abre</Label>
          <Input id="opensAt" name="opensAt" type="datetime-local" defaultValue={defaultOpen} aria-invalid={errors.opensAt ? true : undefined} />
          <FieldError messages={errors.opensAt} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="closesAt">Cierra</Label>
          <Input id="closesAt" name="closesAt" type="datetime-local" defaultValue={defaultClose} aria-invalid={errors.closesAt ? true : undefined} />
          <FieldError messages={errors.closesAt} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">
          Lugares que libera <span className="text-muted-foreground tabular-nums">({total} en total)</span>
        </span>
        <div className="flex flex-wrap gap-2">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar materia o NRC" aria-label="Buscar grupos" className="h-8 w-48" />
          <Button type="button" variant="outline" size="sm" onClick={() => setSeats(Object.fromEntries(visible.filter((g) => left(g) > 0).map((g) => [g.group.id, String(left(g))])))}>
            Liberar todo lo restante
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setSeats({})}>
            Vaciar
          </Button>
        </div>
      </div>
      <div className="max-h-96 overflow-y-auto rounded-xl border border-border">
        <table className="w-full text-[13px]">
          <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Grupo</th>
              <th className="hidden px-3 py-2 font-medium md:table-cell">Horario</th>
              <th className="px-3 py-2 text-right font-medium">Quedan</th>
              <th className="w-24 px-3 py-2 text-right font-medium">Liberar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map((g) => (
              <tr key={g.group.id}>
                <td className="px-3 py-1.5">
                  <span className="font-medium">{g.course.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {g.course.key} · {g.group.section} · NRC {g.group.id}
                  </span>
                </td>
                <td className="hidden px-3 py-1.5 text-xs text-muted-foreground md:table-cell">{formatSessions(g.group.sessions)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">
                  {left(g)}/{g.capacity}
                </td>
                <td className="px-3 py-1.5 text-right">
                  <Input
                    type="number"
                    min={0}
                    max={left(g)}
                    value={seats[g.group.id] ?? ""}
                    onChange={(e) => setSeats((prev) => ({ ...prev, [g.group.id]: e.target.value }))}
                    aria-label={`Lugares a liberar de ${g.course.name} ${g.group.section}`}
                    className="ml-auto h-8 w-20 text-right"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <FieldError messages={errors.releases} />
      {state.error && !state.fieldErrors && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="animate-spin" /> : <Save />} {edit ? "Guardar periodo" : "Programar periodo"}
        </Button>
      </div>
    </form>
  );
}

// ============================================================ Turnos

/**
 * Genera los turnos: primer turno, alumnos por turno y minutos entre turnos.
 * El orden lo pone el sistema: promedio general y, sin promedio, rifa.
 */
export function TurnsForm({ defaultStart, hasTurns }: { defaultStart: string; hasTurns: boolean }) {
  const [state, formAction, isPending] = useActionState(generateTurns, INITIAL);
  useResultToast(state);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="startsAt">Primer turno</Label>
          <Input id="startsAt" name="startsAt" type="datetime-local" defaultValue={toDateTimeLocal(defaultStart)} />
          <FieldError messages={errors.startsAt} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="batchSize">Alumnos por turno</Label>
          <Input id="batchSize" name="batchSize" type="number" min={1} max={500} defaultValue={50} />
          <FieldError messages={errors.batchSize} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="intervalMinutes">Minutos entre turnos</Label>
          <Input id="intervalMinutes" name="intervalMinutes" type="number" min={0} max={1440} defaultValue={30} />
          <FieldError messages={errors.intervalMinutes} />
        </div>
      </div>
      {hasTurns && (
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" name="reshuffle" className="size-4 accent-primary" /> Volver a rifar a los alumnos sin promedio
        </label>
      )}
      {state.error && !state.fieldErrors && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="animate-spin" /> : <Dices />} {hasTurns ? "Regenerar turnos" : "Generar turnos"}
        </Button>
      </div>
    </form>
  );
}
