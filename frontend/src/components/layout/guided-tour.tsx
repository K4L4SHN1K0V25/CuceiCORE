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
 * - Accesible: es un diálogo modal, el foco va al botón principal y no sale de
 *   la tarjeta, Esc sale y no hay animaciones (no distrae ni marea).
 * - Si se abre a mano, se cierra al cambiar de página.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { TOUR } from "@/config/guide";
import { dashboardPathFor } from "@/lib/routes";
import { useLocalFlag } from "@/lib/use-local-flag";
import { cn } from "@/lib/utils";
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

/** Ancho de la tarjeta en escritorio, separación del elemento y margen con la pantalla. */
const CARD_WIDTH = 360;
const CARD_GAP = 16;
const SCREEN_MARGIN = 16;

/**
 * Coloca la tarjeta sin tapar el elemento y siempre dentro de la pantalla:
 * abajo, arriba, a la derecha o a la izquierda, lo primero que quepa. Un elemento
 * muy alto, como el menú lateral, solo deja espacio a sus lados.
 */
function placeCard(rect: DOMRect, cardHeight: number): React.CSSProperties {
  const { innerWidth: width, innerHeight: height } = window;
  const fitTop = (top: number) => Math.max(SCREEN_MARGIN, Math.min(top, height - SCREEN_MARGIN - cardHeight));
  const fitLeft = (left: number) => Math.max(SCREEN_MARGIN, Math.min(left, width - SCREEN_MARGIN - CARD_WIDTH));
  const sideTop = fitTop(rect.top + rect.height / 2 - cardHeight / 2);

  if (height - rect.bottom - CARD_GAP - SCREEN_MARGIN >= cardHeight) return { top: rect.bottom + CARD_GAP, left: fitLeft(rect.left) };
  if (rect.top - CARD_GAP - SCREEN_MARGIN >= cardHeight) return { top: rect.top - CARD_GAP - cardHeight, left: fitLeft(rect.left) };
  if (width - rect.right - CARD_GAP - SCREEN_MARGIN >= CARD_WIDTH) return { top: sideTop, left: rect.right + CARD_GAP };
  if (rect.left - CARD_GAP - SCREEN_MARGIN >= CARD_WIDTH) return { top: sideTop, left: rect.left - CARD_GAP - CARD_WIDTH };
  // Sin espacio libre (pantalla muy pequeña): abajo, aunque tape parte del elemento
  return { top: fitTop(height), left: fitLeft(rect.left) };
}

export function GuidedTour({ role }: { role: Role }) {
  const steps = TOUR[role];
  const pathname = usePathname();
  const mounted = useMounted();
  const [seen, setSeen] = useLocalFlag(`recorrido-visto:${role}`);
  // Página donde se abrió a mano; al navegar a otra deja de coincidir y se cierra
  const [manualPath, setManualPath] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [cardHeight, setCardHeight] = useState(0);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // Al salir de esa página se olvida; si no, se reabriría solo al regresar a ella.
  if (manualPath !== null && manualPath !== pathname) setManualPath(null);

  // Abierto si se pidió, o la primera vez en el inicio del portal.
  const open = mounted && (manualPath === pathname || (!seen && pathname === dashboardPathFor(role)));
  const step = steps[index];

  // Escucha "abrir recorrido" (Guía o menú de usuario).
  useEffect(() => {
    const onStart = () => {
      setIndex(0);
      setManualPath(pathname);
    };
    window.addEventListener(TOUR_EVENT, onStart);
    return () => window.removeEventListener(TOUR_EVENT, onStart);
  }, [pathname]);

  // Ubica y sigue el elemento del paso (también al hacer scroll o cambiar el tamaño).
  useEffect(() => {
    if (!open) return;
    // "nearest" no mueve la página si ya se ve: el menú lateral es fijo y no debe saltar
    findTarget(step.targets)?.scrollIntoView({ block: "nearest", behavior: "auto" });
    const measure = () => {
      // Se busca de nuevo: al girar el celular, el objetivo de escritorio se oculta y lo releva el móvil
      setRect(findTarget(step.targets)?.getBoundingClientRect() ?? null);
      setCardHeight(cardRef.current?.offsetHeight ?? 0);
    };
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
    setManualPath(null);
    setIndex(0);
    setRect(null);
  }

  // Teclado a nivel de documento: un clic en el fondo saca el foco de la tarjeta y Esc debe seguir funcionando.
  // Sin dependencias a propósito: `close` cambia en cada render y se vuelve a enlazar con el valor actual.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
      } else if (e.key === "Tab" && cardRef.current) {
        // Mantiene el foco dentro de la tarjeta, dando la vuelta entre sus botones
        const buttons = [...cardRef.current.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = e.shiftKey ? (current <= 0 ? buttons.length - 1 : current - 1) : (current + 1) % buttons.length;
        e.preventDefault();
        buttons[next]?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;

  const last = index === steps.length - 1;
  const pad = 6;
  // En móvil la tarjeta va siempre abajo de la pantalla; en escritorio, junto al elemento.
  const mobile = window.innerWidth < 640;
  const cardStyle: React.CSSProperties = !rect || mobile ? {} : placeCard(rect, cardHeight);

  return (
    <div className="fixed inset-0 z-[60] print:hidden">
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
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="recorrido-titulo"
        aria-describedby="recorrido-texto"
        // `max-h`: en un celular acostado la tarjeta se desplaza en vez de salirse
        className={cn(
          "fixed max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg",
          !rect ? "inset-x-4 top-1/2 mx-auto max-w-md -translate-y-1/2" : mobile ? "inset-x-3 bottom-3" : "w-[360px]",
        )}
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
