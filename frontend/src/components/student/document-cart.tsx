"use client";

/**
 * "Solicitud de documentos" al estilo SIATCE con diseño de lista de iOS: los
 * 9 documentos con plazo, costo y un botón redondo +/✓; a la derecha, el
 * carrito fijo con cantidades, propósito, formato (control segmentado), el
 * total en vivo y el envío. `asideFooter` va debajo del carrito (recientes).
 *
 * Cada documento marcado viaja como `doc=<tipo>` y su cantidad como
 * `copies-<tipo>`; la Server Action `createDocuments` crea una solicitud por
 * documento y regresa al menú de trámites con los folios creados.
 *
 * Igual que `RequestForm`, se envía con `onSubmit` + `startTransition` para no
 * perder lo capturado si hay errores de validación.
 */
import { useActionState, useState, useTransition } from "react";
import { Check, Clock, Loader2, Plus, ShoppingBasket, TriangleAlert } from "lucide-react";

import { FieldError } from "@/components/shared/field-error";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { CERTIFIED_COPY_TYPES, DOCUMENT_TYPES, REQUEST_PURPOSES } from "@/config/request-types";
import { createDocuments, type ActionState } from "@/lib/actions/student";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DocumentType, RequestCatalog } from "@/types/requests";

const INITIAL: ActionState = {};

/** Plazo legible: "1 día hábil" / "3 días hábiles". */
function daysLabel(days: number): string {
  return days === 1 ? "1 día hábil" : `${days} días hábiles`;
}

/** Carrito de documentos; `preselected` llega marcado (p. ej. desde la paleta de comandos). */
export function DocumentCart({ catalog, preselected, asideFooter }: { catalog: RequestCatalog; preselected?: DocumentType; asideFooter?: React.ReactNode }) {
  const [state, formAction, isPending] = useActionState(createDocuments, INITIAL);
  const [, startTransition] = useTransition();
  // Documento marcado → cantidad de copias.
  const [cart, setCart] = useState<Partial<Record<DocumentType, number>>>(preselected ? { [preselected]: 1 } : {});

  const chosen = DOCUMENT_TYPES.filter((t) => cart[t] !== undefined);
  const total = chosen.reduce((sum, t) => sum + catalog[t].cost * (cart[t] ?? 1), 0);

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
    <form onSubmit={handleSubmit} className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
      {state.error && (
        <Alert variant="destructive" className="lg:col-span-2">
          <TriangleAlert />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {/* ---------------- Lista de documentos (estilo lista de iOS) ---------------- */}
      <fieldset className="st-surface min-w-0 overflow-hidden py-1">
        <legend className="sr-only">Marca los documentos que necesitas</legend>
        <ul className="st-stagger divide-y divide-border [&>li]:ml-5 [&>li>*]:-ml-5">
          {DOCUMENT_TYPES.filter((type) => catalog[type].isEnabled).map((type) => {
            const info = catalog[type];
            const checked = cart[type] !== undefined;
            return (
              <li key={type}>
                {/* Toda la fila es la etiqueta: tocar en cualquier parte marca el documento */}
                <label className={cn("flex cursor-pointer items-center gap-3.5 px-5 py-[11px] transition-colors hover:bg-foreground/[0.03]", checked && "bg-primary/[0.05]")}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{info.title}</span>
                    <span className="flex items-center gap-1 text-[13px] text-muted-foreground">
                      <Clock className="size-3" aria-hidden /> {daysLabel(info.processingDays)}
                      {CERTIFIED_COPY_TYPES.includes(type) && " · solo impreso"}
                    </span>
                  </span>
                  <span className="text-[15px] font-semibold tabular-nums">{formatCurrency(info.cost)}</span>
                  {/* Casilla real (accesible por teclado) dibujada como botón redondo +/✓ */}
                  <input
                    type="checkbox"
                    name="doc"
                    value={type}
                    checked={checked}
                    onChange={(e) => toggle(type, e.target.checked)}
                    aria-label={`${checked ? "Quitar" : "Agregar"} ${info.title}`}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden
                    className="st-press flex size-[30px] shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary transition-colors peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50"
                  >
                    {checked ? <Check className="size-4" /> : <Plus className="size-4" />}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <FieldError messages={state.fieldErrors?.items} />
      </fieldset>

      {/* ---------------- Carrito: lo marcado, propósito, formato y total ---------------- */}
      <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
        <div className="st-surface flex flex-col gap-3.5 p-5">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Tu carrito</h2>
        {chosen.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aún no marcas ningún documento.</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {chosen.map((type) => (
              <li key={type} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1">{catalog[type].title}</span>
                <NativeSelect
                  name={`copies-${type}`}
                  aria-label={`Cantidad de ${catalog[type].title}`}
                  value={cart[type] ?? 1}
                  onChange={(e) => setCart((c) => ({ ...c, [type]: Number(e.target.value) }))}
                  className="w-16"
                  size="sm"
                >
                  {[1, 2, 3].map((n) => (
                    <NativeSelectOption key={n} value={n}>
                      {n}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                <span className="w-14 text-right tabular-nums">{formatCurrency(catalog[type].cost * (cart[type] ?? 1))}</span>
              </li>
            ))}
          </ul>
        )}
        {chosen.length > 0 && <p className="text-xs text-muted-foreground">El importe se suma a tu orden de colegiatura.</p>}

        <div className="flex flex-col gap-2">
          <Label htmlFor="purpose" className="text-[13px] font-normal text-muted-foreground">
            Propósito
          </Label>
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
          <legend className="mb-2 text-[13px] text-muted-foreground">Formato de entrega</legend>
          {/* Control segmentado con radios reales */}
          <div className="flex rounded-[10px] bg-foreground/[0.07] p-0.5">
            {[
              ["digital", "Digital (PDF)"],
              ["impreso", "Impreso"],
            ].map(([value, label], i) => (
              <label
                key={value}
                className="flex flex-1 cursor-pointer items-center justify-center rounded-[8px] py-1.5 text-sm font-medium text-muted-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              >
                <input type="radio" name="format" value={value} defaultChecked={i === 0} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Las copias certificadas siempre se entregan impresas en ventanilla.</p>
          <FieldError messages={state.fieldErrors?.format} />
        </fieldset>

        <p className="flex items-baseline justify-between border-t border-border pt-3">
          <span className="font-semibold">Total</span>
          <span className="text-2xl font-bold tracking-[-0.02em] tabular-nums">{formatCurrency(total)}</span>
        </p>
        <Button type="submit" size="lg" className="st-press h-11 rounded-xl text-[15px] font-semibold" disabled={isPending || chosen.length === 0}>
          {isPending ? <Loader2 className="animate-spin" /> : <ShoppingBasket />}
          {chosen.length > 1 ? `Solicitar ${chosen.length} documentos` : "Solicitar documento"}
        </Button>
        <p className="text-xs text-muted-foreground">Se cargará a tu orden de pago de SIIAU. Recibirás un comprobante en PDF.</p>
        </div>
        {asideFooter}
      </aside>
    </form>
  );
}
