"use client";

/**
 * Cifra que cuenta desde cero hasta su valor al aparecer (promedios,
 * créditos, totales). El servidor pinta el valor final, así que sin JS o con
 * `prefers-reduced-motion` se ve el número correcto de inmediato.
 */
import { useLayoutEffect, useRef } from "react";

interface CountUpProps {
  value: number;
  /** Decimales a mostrar (1 para promedios). */
  decimals?: number;
  /** Duración del conteo en milisegundos. */
  duration?: number;
  className?: string;
}

export function CountUp({ value, decimals = 0, duration = 900, className }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);

  // useLayoutEffect: se reinicia a 0 antes de pintar, así no hay parpadeo del valor final
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Curva de salida (ease-out cúbica): rápido al inicio, se asienta suave
      const eased = 1 - (1 - t) ** 3;
      el.textContent = (value * eased).toFixed(decimals);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    el.textContent = (0).toFixed(decimals);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, decimals, duration]);

  return (
    <span ref={ref} className={className}>
      {value.toFixed(decimals)}
    </span>
  );
}
