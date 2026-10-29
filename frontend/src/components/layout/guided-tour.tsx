"use client";

/**
 * Recorrido guiado de cada portal (tutorial para quien es nuevo).
 *
 * - Se abre solo la primera vez que alguien entra al inicio de su portal;
 *   al terminar o salir se recuerda en este navegador (`recorrido-visto:<rol>`).
 * - Se puede volver a lanzar desde la página Guía o el menú de usuario
 *   (`startTour()` emite un evento que este componente escucha).
 * - Cada paso resalta un elemento real marcado con `data-tour="…"` (el
 *   primero visible de `targets`); sin objetivo, la tarjeta va al centro.
 * - Accesible: es un diálogo modal, el foco va al botón principal, Esc sale y
 *   no hay animaciones (no distrae ni marea).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { TOUR } from "@/config/guide";
import { dashboardPathFor } from "@/lib/routes";
import { useLocalFlag } from "@/lib/use-local-flag";
import type { Role } from "@/types/roles";

const TOUR_EVENT = "cuceicore:recorrido";

/** Abre el recorrido del portal actual desde cualquier parte de la app. */
export function startTour() {
  window.dispatchEvent(new Event(TOUR_EVENT));
}

/** `true` solo en el navegador (evita pintar el recorrido en el HTML del servidor). */
const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

/** Primer elemento visible con alguno de los `data-tour` indicados. */
function findTarget(targets: string[] | undefined): HTMLElement | null {
  for (const t of targets ?? []) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${t}"]`)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

export function GuidedTour({ role }: { role: Role }) {
  const steps = TOUR[role];
  const pathname = usePathname();
  const mounted = useMounted();
  const [seen, setSeen] = useLocalFlag(`recorrido-visto:${role}`);
  const [manual, setManual] = useState(false);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);

  // Abierto si se pidió, o la primera vez en el inicio del portal.
  const open = mounted && (manual || (!seen && pathname === dashboardPathFor(role)));
  const step = steps[index];

  // Escucha "abrir recorrido" (Guía o menú de usuario).
  useEffect(() => {
    const onStart = () => {
      setIndex(0);
      setManual(true);
    };
    window.addEventListener(TOUR_EVENT, onStart);
    return () => window.removeEventListener(TOUR_EVENT, onStart);
  }, []);

  // Ubica y sigue el elemento del paso (también al hacer scroll o cambiar el tamaño).
  useEffect(() => {
    if (!open) return;
    const el = findTarget(step.targets);
    el?.scrollIntoView({ block: "center", behavior: "auto" });
    const measure = () => setRect(el ? el.getBoundingClientRect() : null);
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    primaryRef.current?.focus();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, step]);

  function close() {
    setSeen(true);
    setManual(false);
    setIndex(0);
    setRect(null);
  }

  if (!open) return null;

  const last = index === steps.length - 1;
  const pad = 6;
  // Tarjeta: debajo del elemento si cabe, si no arriba; en móvil, siempre abajo de la pantalla.
  const mobile = window.innerWidth < 640;
  const below = rect ? window.innerHeight - rect.bottom > 260 : false;
  const cardStyle: React.CSSProperties =
    !rect || mobile
      ? {}
      : {
          top: below ? rect.bottom + pad + 10 : undefined,
          bottom: below ? undefined : window.innerHeight - rect.top + pad + 10,
          left: Math.min(Math.max(16, rect.left), window.innerWidth - 16 - 360),
        };

  return (
    <div
      className="fixed inset-0 z-[60] print:hidden"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      {/* Velo: sin objetivo oscurece todo; con objetivo, una "ventana" iluminada alrededor del elemento */}
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-lg ring-3 ring-highlight"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px oklch(0 0 0 / 0.55)",
          }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-black/55" />
      )}

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recorrido-titulo"
        aria-describedby="recorrido-texto"
        className={
          !rect
            ? "fixed inset-x-4 top-1/2 mx-auto max-w-md -translate-y-1/2 rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg"
            : mobile
              ? "fixed inset-x-3 bottom-3 rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg"
              : "fixed w-[360px] rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg"
        }
        style={cardStyle}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground">
            Paso {index + 1} de {steps.length}
          </p>
          <Button variant="ghost" size="sm" className="-mr-2 text-muted-foreground" onClick={close}>
            <X /> Salir
          </Button>
        </div>
        <h2 id="recorrido-titulo" className="font-heading text-lg font-semibold">
          {step.title}
        </h2>
        <p id="recorrido-texto" className="mt-1 text-sm leading-relaxed">
          {step.body}
        </p>

        {/* Avance visual: un punto por paso, el actual más largo */}
        <div aria-hidden className="mt-4 flex gap-1.5">
          {steps.map((s, i) => (
            <span key={s.title} className={i === index ? "h-1.5 w-5 rounded-full bg-primary" : "h-1.5 w-1.5 rounded-full bg-muted-foreground/30"} />
          ))}
        </div>

        <div className="mt-4 flex justify-between gap-2">
          <Button variant="outline" onClick={() => setIndex(index - 1)} disabled={index === 0}>
            <ArrowLeft /> Anterior
          </Button>
          <Button ref={primaryRef} onClick={() => (last ? close() : setIndex(index + 1))}>
            {last ? (
              <>
                <Check /> Terminar
              </>
            ) : (
              <>
                Siguiente <ArrowRight />
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Botón "Ver el recorrido guiado" (lo usa la página Guía, que es Server Component). */
export function StartTourButton() {
  return (
    <Button size="lg" onClick={startTour}>
      <ArrowRight /> Ver el recorrido guiado
    </Button>
  );
}
