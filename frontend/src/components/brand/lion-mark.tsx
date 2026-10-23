/**
 * León de CuceiCORE: cabeza de león geométrica y facetada ("low-poly"), en
 * dorado y azul marino UdeG. El estilo facetado remite a la ingeniería
 * (mallas, polígonos) y el león al orgullo universitario.
 *
 * Es un diseño ORIGINAL: no reproduce el escudo de la UdeG ni el logo de
 * Leones Negros, que son marcas registradas.
 *
 * Con `animated`:
 *  - el león "respira" con un halo dorado (`animate-lion-glow`), y
 *  - un destello diagonal cruza la melena (`animate-lion-shine`).
 * Ambas animaciones viven en globals.css y se apagan con prefers-reduced-motion.
 *
 * Es decorativo (aria-hidden): siempre va junto al nombre de la plataforma.
 * Funciona como Server Component (useId es válido en RSC).
 */
import { useId } from "react";

import { cn } from "@/lib/utils";

/** Facetas de la melena: 12 picos de una estrella centrada en (32, 33). */
const MANE_FACETS = [
  "26.2,11.3 32,3 37.8,11.3",
  "37.8,11.3 47,7 47.9,17.1",
  "47.9,17.1 58,18 53.7,27.2",
  "53.7,27.2 62,33 53.7,38.8",
  "53.7,38.8 58,48 47.9,48.9",
  "47.9,48.9 47,59 37.8,54.7",
  "37.8,54.7 32,63 26.2,54.7",
  "26.2,54.7 17,59 16.1,48.9",
  "16.1,48.9 6,48 10.3,38.8",
  "10.3,38.8 2,33 10.3,27.2",
  "10.3,27.2 6,18 16.1,17.1",
  "16.1,17.1 17,7 26.2,11.3",
];
/** Polígono interior de la melena (une las bases de los picos). */
const MANE_CORE = "37.8,11.3 47.9,17.1 53.7,27.2 53.7,38.8 47.9,48.9 37.8,54.7 26.2,54.7 16.1,48.9 10.3,38.8 10.3,27.2 16.1,17.1 26.2,11.3";
/** Silueta completa (melena) para recortar el destello. */
const SILHOUETTE = "32,3 37.8,11.3 47,7 47.9,17.1 58,18 53.7,27.2 62,33 53.7,38.8 58,48 47.9,48.9 47,59 37.8,54.7 32,63 26.2,54.7 17,59 16.1,48.9 6,48 10.3,38.8 2,33 10.3,27.2 6,18 16.1,17.1 17,7 26.2,11.3";

/** Colores de marca fijos (iguales en tema claro y oscuro). */
const C = {
  maneLight: "#F7C33A",
  maneDark: "#E39A12",
  maneCore: "#ECAB1F",
  faceLight: "#FFF8E8",
  faceShade: "#F1E2C0",
  muzzle: "#E8D3A6",
  ink: "#0E1F4D", // Azul marino UdeG para ojos y nariz
};

interface LionMarkProps {
  className?: string;
  /** Activa el halo dorado y el destello (para el login y la bienvenida). */
  animated?: boolean;
}

export function LionMark({ className, animated = false }: LionMarkProps) {
  // Ids únicos por instancia: puede haber varios leones en la misma página.
  const id = useId();
  const clipId = `${id}-clip`;
  const shineId = `${id}-shine`;

  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("overflow-visible", animated && "animate-lion-glow", className)}>
      <defs>
        <clipPath id={clipId}>
          <polygon points={SILHOUETTE} />
        </clipPath>
        <linearGradient id={shineId} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.7" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Melena: picos alternando dos dorados para el efecto facetado */}
      {MANE_FACETS.map((points, i) => (
        <polygon key={points} points={points} fill={i % 2 === 0 ? C.maneLight : C.maneDark} />
      ))}
      <polygon points={MANE_CORE} fill={C.maneCore} />

      {/* Orejas */}
      <polygon points="20,14 26,16.5 21.5,21" fill={C.maneDark} />
      <polygon points="44,14 38,16.5 42.5,21" fill={C.maneDark} />

      {/* Cara: mitad izquierda clara y derecha sombreada (luz desde la izquierda) */}
      <polygon points="32,15 22,19 18,28 20,38 26,48 32,51" fill={C.faceLight} />
      <polygon points="32,15 42,19 46,28 44,38 38,48 32,51" fill={C.faceShade} />

      {/* Hocico, ojos y nariz */}
      <polygon points="25,41 28,39 32,43.5 36,39 39,41 36,46 32,47.5 28,46" fill={C.muzzle} />
      <polygon points="22.5,29 29,30.5 25,32.5" fill={C.ink} />
      <polygon points="41.5,29 35,30.5 39,32.5" fill={C.ink} />
      <polygon points="28,39 36,39 32,43.5" fill={C.ink} />
      <polyline points="32,43.5 32,46" stroke={C.ink} strokeWidth="1" strokeLinecap="round" fill="none" />

      {/* Destello: franja de luz inclinada que cruza la silueta (solo animado) */}
      {animated && (
        <g clipPath={`url(#${clipId})`}>
          <g className="animate-lion-shine">
            <rect x="-14" y="-10" width="16" height="84" fill={`url(#${shineId})`} transform="rotate(20 32 32)" />
          </g>
        </g>
      )}
    </svg>
  );
}
