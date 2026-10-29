"use client";

/**
 * Carrusel de noticias públicas de la UdeG (login).
 *
 * Accesible según el patrón de carrusel de WAI-ARIA y pensado para no
 * distraer (TDAH):
 *  - Avanza solo cada 7 s, pero se detiene al pasar el cursor, al enfocarlo
 *    con el teclado o con el botón "Pausar" (y no avanza nunca si el sistema
 *    pide reducir el movimiento).
 *  - Flechas, puntos y botón de pausa con texto visible.
 *  - Las noticias ocultas son `inert`: el teclado no entra en ellas.
 *  - Mientras rota solo, el lector de pantalla no anuncia cada cambio; en
 *    pausa sí (aria-live="polite").
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Newspaper, Pause, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { NEWS, NEWS_PORTAL } from "@/config/news";
import { cn } from "@/lib/utils";

const INTERVAL_MS = 7000;

/** `true` si el sistema operativo pide reducir el movimiento. */
function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true, // en el servidor no rota (evita diferencias al hidratar)
  );
}

export function NewsCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const reducedMotion = useReducedMotion();
  const rotating = !paused && !interacting && !reducedMotion;
  const count = NEWS.length;
  const go = (i: number) => setIndex((i + count) % count);

  // Avance automático (solo mientras nadie lo está usando).
  useEffect(() => {
    if (!rotating) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL_MS);
    return () => clearInterval(id);
  }, [rotating, count]);

  return (
    <section
      aria-roledescription="carrusel"
      aria-label="Noticias de la UdeG"
      className="w-full max-w-xl rounded-xl border bg-card p-5 text-card-foreground"
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocus={() => setInteracting(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setInteracting(false);
      }}
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
          <Newspaper className="size-5 text-primary" aria-hidden />
          Noticias de la UdeG
        </h2>
        <Button variant="ghost" size="sm" onClick={() => setPaused(!paused)} aria-pressed={paused}>
          {paused ? <Play /> : <Pause />}
          {paused ? "Reanudar" : "Pausar"}
        </Button>
      </div>

      {/* Pista: todas las noticias en fila; se desliza una posición por cambio */}
      <div className="overflow-hidden" aria-live={rotating ? "off" : "polite"}>
        <div
          className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {NEWS.map((item, i) => {
            const Icon = item.icon;
            const active = i === index;
            return (
              <article
                key={item.id}
                aria-roledescription="noticia"
                aria-label={`${i + 1} de ${count}`}
                aria-hidden={!active}
                inert={!active}
                className="flex w-full shrink-0 gap-4"
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-6" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{item.section}</p>
                  <h3 className="mt-0.5 font-medium">{item.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{item.summary}</p>
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Leer en el portal <ExternalLink className="size-3.5" aria-hidden />
                    <span className="sr-only">(se abre en otra pestaña)</span>
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Controles: anterior, puntos (uno por noticia) y siguiente */}
      <div className="mt-5 flex items-center justify-between gap-2">
        <Button variant="outline" size="icon-sm" onClick={() => go(index - 1)} aria-label="Noticia anterior">
          <ChevronLeft />
        </Button>
        <div className="flex gap-1.5">
          {NEWS.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => go(i)}
              aria-label={`Ir a la noticia ${i + 1}: ${item.title}`}
              aria-current={i === index}
              className={cn(
                "relative h-2 rounded-full transition-all pointer-coarse:after:absolute pointer-coarse:after:-inset-3",
                i === index ? "w-6 bg-primary" : "w-2 bg-muted-foreground/30 hover:bg-muted-foreground/60",
              )}
            />
          ))}
        </div>
        <Button variant="outline" size="icon-sm" onClick={() => go(index + 1)} aria-label="Noticia siguiente">
          <ChevronRight />
        </Button>
      </div>

      <a
        href={NEWS_PORTAL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 block text-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        Ver más noticias en udg.mx
      </a>
    </section>
  );
}
