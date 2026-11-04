"use client";

/**
 * Piezas interactivas de colegiaturas y situación escolar del administrativo:
 *  - `TuitionPeriodForm`: importes y fecha límite del calendario.
 *  - `GenerateOrdersButton`: emite las órdenes que falten.
 *  - `OrderActions`: conciliar, rechazar, prorrogar, condonar o registrar un pago en ventanilla.
 *  - `StandingChange`: cambio directo de situación escolar, con motivo.
 */
import { useActionState, useEffect, useState, useTransition } from "react";
import { Loader2, ReceiptText, Save } from "lucide-react";
import { toast } from "sonner";

import { FieldError } from "@/components/shared/field-error";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { changeStanding, generateTuitionOrders, saveTuitionPeriod, tuitionAction } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/student";
import { safeAction } from "@/lib/safe-action";
import type { StudentStatus, TuitionStatus } from "@/types/tuition";

const INITIAL: ActionState = {};

/** Muestra el resultado de una acción en un toast. */
function useResultToast(state: ActionState) {
  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
    else if (state.error) toast.error(state.error);
  }, [state]);
}

/** Importes y fecha límite; las órdenes sin pagar los toman al guardar. */
export function TuitionPeriodForm({ tuitionAmount, hologramAmount, dueOn }: { tuitionAmount: number; hologramAmount: number; dueOn: string }) {
  const [state, formAction, isPending] = useActionState(saveTuitionPeriod, INITIAL);
  useResultToast(state);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tuitionAmount">Matrícula (MXN)</Label>
          <Input id="tuitionAmount" name="tuitionAmount" type="number" min={0} step="0.01" defaultValue={tuitionAmount} />
          <FieldError messages={errors.tuitionAmount} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hologramAmount">Holograma (MXN)</Label>
          <Input id="hologramAmount" name="hologramAmount" type="number" min={0} step="0.01" defaultValue={hologramAmount} />
          <FieldError messages={errors.hologramAmount} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dueOn">Fecha límite</Label>
          <Input id="dueOn" name="dueOn" type="date" defaultValue={dueOn} />
          <FieldError messages={errors.dueOn} />
        </div>
      </div>
      <Button type="submit" variant="outline" disabled={isPending} className="self-start">
        {isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />} Guardar
      </Button>
    </form>
  );
}

/** Emite la orden de cada alumno vigente que aún no la tiene. */
export function GenerateOrdersButton({ missing }: { missing: number }) {
  const [isPending, start] = useTransition();
  const generate = () =>
    start(async () => {
      const result = await safeAction(() => generateTuitionOrders());
      if (result.ok) toast.success(result.message ?? "Listo.");
      else if (result.error) toast.error(result.error);
    });
  return (
    <Button onClick={generate} disabled={isPending || missing === 0}>
      {isPending ? <Loader2 className="animate-spin" aria-hidden /> : <ReceiptText aria-hidden />}
      {missing === 0 ? "Todas las órdenes emitidas" : `Emitir ${missing} ${missing === 1 ? "orden" : "órdenes"}`}
    </Button>
  );
}

/** Texto de cada acción sobre una orden. */
const ACTIONS = {
  confirm: { title: "Registrar el pago", needsNote: false, cta: "Registrar" },
  reject: { title: "Rechazar el pago reportado", needsNote: true, cta: "Rechazar" },
  extend: { title: "Dar prórroga", needsNote: true, cta: "Autorizar" },
  waive: { title: "Condonar la colegiatura", needsNote: true, cta: "Condonar" },
} as const;
type OrderAction = keyof typeof ACTIONS;

/** Botón de una acción con su diálogo (motivo y, en la prórroga, nueva fecha). */
function OrderActionButton({ orderId, action, label, description, dueOn }: { orderId: string; action: OrderAction; label: string; description: string; dueOn: string }) {
  const [wantOpen, setWantOpen] = useState(false);
  const [state, formAction, isPending] = useActionState(tuitionAction, INITIAL);
  useResultToast(state);
  // Resultado vigente al abrir: si llega uno nuevo y correcto, el diálogo se cierra solo.
  const [openedWith, setOpenedWith] = useState(state);
  const open = wantOpen && !(state.ok && state !== openedWith);
  const setOpen = (next: boolean) => {
    setWantOpen(next);
    if (next) setOpenedWith(state);
  };
  const info = ACTIONS[action];
  const errors = state.fieldErrors ?? {};
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant={action === "confirm" ? "default" : "outline"} />}>{label}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{info.title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form action={formAction} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={orderId} />
          <input type="hidden" name="action" value={action} />
          {action === "extend" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`due-${orderId}`}>Nueva fecha límite</Label>
              <Input id={`due-${orderId}`} name="dueOn" type="date" defaultValue={dueOn} />
              <FieldError messages={errors.dueOn} />
            </div>
          )}
          {info.needsNote && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`note-${action}-${orderId}`}>Motivo (lo ve el alumno)</Label>
              <Textarea id={`note-${action}-${orderId}`} name="note" rows={3} maxLength={500} aria-invalid={!!errors.note} />
              <FieldError messages={errors.note} />
            </div>
          )}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancelar</DialogClose>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" aria-hidden />} {info.cta}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Acciones que aplican al estado de la orden; una orden cerrada no tiene ninguna. */
export function OrderActions({ orderId, status, dueOn, studentName }: { orderId: string; status: TuitionStatus; dueOn: string; studentName: string }) {
  if (status !== "pendiente" && status !== "por-conciliar") return null;
  const common = { orderId, dueOn };
  return (
    <div className="flex flex-wrap gap-1.5">
      {status === "por-conciliar" ? (
        <>
          <OrderActionButton {...common} action="confirm" label="Conciliar" description={`Confirmas que el pago de ${studentName} se localizó. La orden queda pagada.`} />
          <OrderActionButton {...common} action="reject" label="No localizado" description={`La orden de ${studentName} vuelve a quedar por pagar.`} />
        </>
      ) : (
        <>
          <OrderActionButton {...common} action="confirm" label="Pago en ventanilla" description={`Registra que ${studentName} pagó en la ventanilla de Control Escolar.`} />
          <OrderActionButton {...common} action="extend" label="Prórroga" description={`Solo cambia la fecha límite de ${studentName}.`} />
        </>
      )}
      <OrderActionButton {...common} action="waive" label="Condonar" description={`${studentName} ya no tendrá que pagar esta orden. Normalmente la autoriza la Comisión de Condonaciones y Becas.`} />
    </div>
  );
}

/** Cambio directo de situación escolar: elegir situación, escribir motivo y confirmar. */
export function StandingChange({ code, name, transitions }: { code: string; name: string; transitions: StudentStatus[] }) {
  const [state, formAction, isPending] = useActionState(changeStanding, INITIAL);
  useResultToast(state);
  const errors = state.fieldErrors ?? {};
  if (transitions.length === 0) return <p className="text-xs text-muted-foreground">Sin cambios directos: depende de la solicitud del alumno.</p>;
  return (
    <details className="text-[13px]">
      <summary className="cursor-pointer font-medium text-primary">Cambiar situación</summary>
      <form action={formAction} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="code" value={code} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`status-${code}`}>Nueva situación de {name}</Label>
          <NativeSelect id={`status-${code}`} name="status" className="w-full">
            {transitions.map((t) => (
              <NativeSelectOption key={t} value={t}>
                {t}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`note-${code}`}>Motivo (lo ve el alumno)</Label>
          <Textarea id={`note-${code}`} name="note" rows={2} maxLength={500} aria-invalid={!!errors.note} />
          <FieldError messages={errors.note} />
        </div>
        <Button type="submit" size="sm" disabled={isPending} className="self-start">
          {isPending && <Loader2 className="animate-spin" aria-hidden />} Aplicar cambio
        </Button>
      </form>
    </details>
  );
}
