"use client";

/**
 * Elegir forma de pago y pagar la colegiatura. Es una simulación: no se piden
 * datos de tarjeta en ningún caso. Antes de enviar se confirma el importe.
 */
import { useState, useTransition } from "react";
import { Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { PAYMENT_METHODS } from "@/config/tuition";
import { payTuition } from "@/lib/actions/student";
import { safeAction } from "@/lib/safe-action";
import { formatCurrency } from "@/lib/format";

/** Las que puede elegir el alumno; la ventanilla la registra Control Escolar. */
const CHOICES = ["tarjeta", "transferencia", "banco"] as const;

export function TuitionPayForm({ total }: { total: number }) {
  const [method, setMethod] = useState<(typeof CHOICES)[number]>("tarjeta");
  const [open, setOpen] = useState(false);
  const [isPending, start] = useTransition();

  /** Registra el pago y avisa el resultado. */
  const confirm = () =>
    start(async () => {
      const result = await safeAction(() => payTuition(method));
      if (result.ok) {
        toast.success(result.message ?? "Listo.");
        setOpen(false);
      } else if (result.error) toast.error(result.error);
    });

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="grid gap-2 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-medium">Forma de pago</legend>
        {CHOICES.map((choice) => (
          <label key={choice} className="flex cursor-pointer gap-2 rounded-xl border p-3 text-sm has-checked:border-primary has-checked:bg-primary/5">
            <input type="radio" name="method" value={choice} checked={method === choice} onChange={() => setMethod(choice)} className="mt-0.5 accent-primary" />
            <span>
              <span className="block font-medium">{PAYMENT_METHODS[choice].label}</span>
              <span className="block text-xs text-muted-foreground">{PAYMENT_METHODS[choice].hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger render={<Button className="self-start" />}>
          <Wallet aria-hidden /> {method === "tarjeta" ? `Pagar ${formatCurrency(total)}` : "Ya hice mi pago"}
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{method === "tarjeta" ? "¿Confirmas el pago?" : "¿Reportar tu pago?"}</DialogTitle>
            <DialogDescription>
              {method === "tarjeta"
                ? `Se registrará un pago simulado de ${formatCurrency(total)}. No se realiza ningún cargo real.`
                : `Control Escolar buscará tu pago de ${formatCurrency(total)} por ${PAYMENT_METHODS[method].label.toLowerCase()} y te avisará al conciliarlo.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>
            <Button onClick={confirm} disabled={isPending}>
              {isPending && <Loader2 className="animate-spin" aria-hidden />} Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
