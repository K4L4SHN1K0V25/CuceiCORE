"use client";
/**
 * Noticias públicas de la UdeG en el acceso, como tarjetas de vidrio
 * (igual al mockup): la noticia actual en vidrio claro con punto dorado y,
 * debajo, la siguiente más tenue como adelanto. Abajo, los puntos (el
 * activo se alarga) y un botón de pausa.
 *
 * Accesible según el patrón de carrusel de WAI-ARIA y pensado para no
 * distraer:
 *  - Avanza solo cada 7 s, pero se detiene al pasar el cursor, al enfocarlo
 *    con el teclado o con el botón de pausa (y nunca avanza si el sistema
 *    pide reducir el movimiento).
 *  - La tarjeta de adelanto es un botón que avanza a esa noticia.
 *  - Mientras rota solo, el lector de pantalla no anuncia cada cambio; en
 *    pausa sí (aria-live="polite").
 * Cada cambio entra con el resorte (`st-rise`).
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { ExternalLink, Pause, Play } from "lucide-react";

import { cn } from "@/lib/utils";
import type { NewsItem } from "@/types/news";

const INTERVAL_MS = 7000;
/** Portal oficial de noticias (enlace "Más en udg.mx"). */
const NEWS_PORTAL = "https://www.udg.mx/es/noticias";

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

export function NewsCarousel({ news }: { news: NewsItem[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const reducedMotion = useReducedMotion();
  const rotating = !paused && !interacting && !reducedMotion;
  const count = news.length;
  const current = news[index % count];
  const next = news[(index + 1) % count];

  // Avance automático (solo mientras nadie lo está usando)
  useEffect(() => {
    if (!rotating) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL_MS);
    return () => clearInterval(id);
  }, [rotating, count]);

  // Sin noticias publicadas (o sin API) el acceso se queda sin carrusel.
  if (!current || !next) return null;

  return (
    <section
      aria-roledescription="carrusel"
      aria-label="Noticias de la UdeG"
      className="flex flex-col gap-2.5"
      onMouseEnter={() => setInteracting(true)}
      onMouseLeave={() => setInteracting(false)}
      onFocus={() => setInteracting(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setInteracting(false);
      }}
    >
      <div aria-live={rotating ? "off" : "polite"}>
        {/* Noticia actual: vidrio claro con filo de luz arriba; `key` reinicia la entrada */}
        <article
          key={current.id}
          aria-roledescription="noticia"
          aria-label={`${index + 1} de ${count}`}
          className="st-rise st-material flex items-start gap-3.5 rounded-2xl border-t border-white/14 bg-white/8 px-[18px] py-4"
        >
          <span aria-hidden className="mt-[7px] size-2 shrink-0 rounded-full bg-[#e3b23c]" />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.04em] text-[#c3cde0] uppercase">{current.section}</p>
            <h3 className="mt-0.5 text-[15px] font-semibold text-white">{current.title}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-[#c3cde0]">{current.summary}</p>
            <a
              href={current.href}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-[#e3b23c] hover:underline"
            >
              Leer en el portal <ExternalLink className="size-3.5" aria-hidden />
              <span className="sr-only">(se abre en otra pestaña)</span>
            </a>
          </div>
        </article>
      </div>

      {/* Adelanto de la siguiente: más tenue; al tocarlo avanza */}
      {count > 1 && (
        <button
          type="button"
          onClick={() => setIndex((index + 1) % count)}
          className="st-press flex items-start gap-3.5 rounded-2xl bg-white/5 px-[18px] py-3.5 text-left hover:bg-white/8"
          aria-label={`Siguiente noticia: ${next.title}`}
        >
          <span aria-hidden className="mt-[7px] size-2 shrink-0 rounded-full bg-[#7fa6e0]" />
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-semibold text-white">{next.title}</span>
            <span className="block truncate text-[13px] text-[#c3cde0]">{next.summary}</span>
          </span>
        </button>
      )}

      {/* Controles: puntos (el activo se alarga) y pausa */}
      <div className="mt-3 flex items-center gap-3">
        <div className="flex gap-1.5">
          {news.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Ir a la noticia ${i + 1}: ${item.title}`}
              aria-current={i === index}
              className={cn(
                "relative h-1.5 rounded-full transition-[width,background-color] duration-500 ease-[var(--ease-spring)] pointer-coarse:after:absolute pointer-coarse:after:-inset-3",
                i === index ? "w-[22px] bg-white" : "w-1.5 bg-white/35 hover:bg-white/60",
              )}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          aria-pressed={paused}
          aria-label={paused ? "Reanudar noticias" : "Pausar noticias"}
          className="st-press flex size-7 items-center justify-center rounded-full text-[#c3cde0] hover:bg-white/10 hover:text-white"
        >
          {paused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}
        </button>
        <a href={NEWS_PORTAL} target="_blank" rel="noopener noreferrer" className="ml-auto text-xs text-[#8d9bb5] hover:text-white hover:underline">
          Más en udg.mx
        </a>
      </div>
    </section>
  );
}
