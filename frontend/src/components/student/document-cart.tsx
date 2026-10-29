"use client";

/**
 * "Solicitud de documentos" al estilo SIATCE: lista de los 9 documentos con
 * casilla, cantidad, plazo y costo; el alumno marca varios, elige propósito y
 * formato, y los pide de una vez. El total se calcula en vivo.
 *
 * Cada documento marcado viaja como `doc=<tipo>` y su cantidad como
 * `copies-<tipo>`; la Server Action `createDocuments` crea una solicitud por
 * documento y regresa al menú de trámites con los folios creados.
 *
 * Igual que `RequestForm`, se envía con `onSubmit` + `startTransition` para no
 * perder lo capturado si hay errores de validación.
 */
import { useActionState, useState, useTransition } from "react";
import { Clock, Loader2, ShoppingBasket, TriangleAlert } from "lucide-react";

import { FieldError } from "@/components/shared/field-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { CERTIFIED_COPY_TYPES, DOCUMENT_TYPES, REQUEST_PURPOSES, REQUEST_TYPES } from "@/config/request-types";
import { createDocuments, type ActionState } from "@/lib/actions/student";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DocumentType } from "@/types/requests";

const INITIAL: ActionState = {};

/** Plazo legible: "1 día hábil" / "3 días hábiles". */
function daysLabel(days: number): string {
  return days === 1 ? "1 día hábil" : `${days} días hábiles`;
}

/** Carrito de documentos; `preselected` llega marcado (p. ej. desde la paleta de comandos). */
export function DocumentCart({ preselected }: { preselected?: DocumentType }) {
  const [state, formAction, isPending] = useActionState(createDocuments, INITIAL);
  const [, startTransition] = useTransition();
  // Documento marcado → cantidad de copias.
  const [cart, setCart] = useState<Partial<Record<DocumentType, number>>>(preselected ? { [preselected]: 1 } : {});

  const chosen = DOCUMENT_TYPES.filter((t) => cart[t] !== undefined);
  const total = chosen.reduce((sum, t) => sum + REQUEST_TYPES[t].cost * (cart[t] ?? 1), 0);

  /** Marca o desmarca un documento (al marcarlo empieza con 1 copia). */
  const toggle = (type: DocumentType, checked: boolean) =>
    setCart((c) => {
      const next = { ...c };
      if (checked) next[type] = 1;
      else delete next[type];
      return next;
    });

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {state.error && (
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {/* ---------------- Lista de documentos ---------------- */}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Marca los documentos que necesitas e indica la cantidad</legend>
        {DOCUMENT_TYPES.map((type) => {
          const info = REQUEST_TYPES[type];
          const checked = cart[type] !== undefined;
          return (
            <div
              key={type}
              className={cn(
                "flex flex-col gap-3 rounded-lg border p-3 transition-colors sm:flex-row sm:items-center",
                checked && "border-primary bg-primary/5",
              )}
            >
              <label className="flex flex-1 cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="doc"
                  value={type}
                  checked={checked}
                  onChange={(e) => toggle(type, e.target.checked)}
                  className="mt-1 size-4 accent-primary"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{info.title}</span>
                  <span className="block text-xs text-muted-foreground">{info.description}</span>
                  <span className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    <Clock className="size-3" aria-hidden /> {daysLabel(info.processingDays)}
                    {CERTIFIED_COPY_TYPES.includes(type) && " · solo impreso"}
                  </span>
                </span>
              </label>
              <div className="flex items-center justify-between gap-3 pl-7 sm:justify-end sm:pl-0">
                {/* Deshabilitado = no se envía: solo viajan las cantidades de lo marcado */}
                <NativeSelect
                  name={`copies-${type}`}
                  aria-label={`Cantidad de ${info.title}`}
                  value={cart[type] ?? 1}
                  disabled={!checked}
                  onChange={(e) => setCart((c) => ({ ...c, [type]: Number(e.target.value) }))}
                  className="w-20"
                >
                  {[1, 2, 3].map((n) => (
                    <NativeSelectOption key={n} value={n}>
                      {n}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <span className="w-16 text-right text-sm tabular-nums">{formatCurrency(info.cost)}</span>
              </div>
            </div>
          );
        })}
        <FieldError messages={state.fieldErrors?.items} />
      </fieldset>

      {/* ---------------- Propósito y formato (aplican a todo lo marcado) ---------------- */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="purpose">Propósito</Label>
          <NativeSelect id="purpose" name="purpose" className="w-full" defaultValue="" aria-invalid={!!state.fieldErrors?.purpose}>
            <NativeSelectOption value="" disabled>
              Selecciona una opción
            </NativeSelectOption>
            {REQUEST_PURPOSES.map((p) => (
              <NativeSelectOption key={p} value={p}>
                {p}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldError messages={state.fieldErrors?.purpose} />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Formato de entrega</legend>
          <div className="flex gap-2">
            {[
              ["digital", "Digital (PDF)"],
              ["impreso", "Impreso"],
            ].map(([value, label], i) => (
              <label
                key={value}
                className="flex flex-1 cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm has-checked:border-primary has-checked:bg-primary/5"
              >
                <input type="radio" name="format" value={value} defaultChecked={i === 0} className="accent-primary" />
                {label}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Las copias certificadas siempre se entregan impresas en ventanilla.</p>
          <FieldError messages={state.fieldErrors?.format} />
        </fieldset>
      </div>

      {/* ---------------- Resumen y envío ---------------- */}
      <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm">
          {chosen.length === 0 ? (
            "Aún no marcas ningún documento."
          ) : (
            <>
              {chosen.length} {chosen.length === 1 ? "documento" : "documentos"} · Total{" "}
              <strong className="tabular-nums">{formatCurrency(total)}</strong>
              <span className="block text-xs text-muted-foreground">Se cargará a tu orden de pago de SIIAU.</span>
            </>
          )}
        </p>
        <Button type="submit" size="lg" disabled={isPending || chosen.length === 0}>
          {isPending ? <Loader2 className="animate-spin" /> : <ShoppingBasket />}
          Solicitar documentos seleccionados
        </Button>
      </div>
    </form>
  );
}
