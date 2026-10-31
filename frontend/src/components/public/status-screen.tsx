/**
 * Pantalla de estado a pantalla completa (404 y error), con el lenguaje del
 * acceso: fondo marino UdeG con degradado radial, el león con su brillo
 * dorado, el código como antetítulo, un título grande, la explicación y las
 * acciones en píldora. Cada pieza entra escalonada con el resorte.
 *
 * No usa hooks, así que sirve tanto en Server Components (not-found) como en
 * el límite de error (Client Component).
 */
import { LionMark } from "@/components/brand/lion-mark";

interface StatusScreenProps {
  /** Antetítulo pequeño y dorado (p. ej. "ERROR 404"). */
  code: string;
  title: string;
  description: string;
  /** Botones o enlaces (ya con su estilo de píldora). */
  actions: React.ReactNode;
  /** Dato técnico opcional (p. ej. el identificador del error). */
  detail?: string;
}

/** Clases de la píldora principal (blanca) y secundaria (vidrio) para las acciones. */
export const PRIMARY_PILL =
  "st-press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-[#0b1e3f] hover:bg-white/90 focus-visible:ring-4 focus-visible:ring-white/30 focus-visible:outline-none";
export const SECONDARY_PILL =
  "st-press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-white/10 px-6 text-[15px] font-semibold text-white hover:bg-white/15 focus-visible:ring-4 focus-visible:ring-white/30 focus-visible:outline-none";

export function StatusScreen({ code, title, description, actions, detail }: StatusScreenProps) {
  return (
    <main
      data-portal="acceso"
      className="flex min-h-svh items-center justify-center bg-[#0b1e3f] bg-[radial-gradient(900px_520px_at_50%_0%,#16386e_0%,#0b1e3f_65%)] px-6 py-16 text-center text-white"
    >
      <div className="st-stagger flex max-w-lg flex-col items-center gap-4">
        {/* León con brillo dorado que respira (se detiene con movimiento reducido) */}
        <span className="mb-2 flex size-24 items-center justify-center rounded-[28px] bg-white/8 shadow-[inset_0_1px_0_rgb(255_255_255/14%)]">
          <LionMark className="size-16" animated />
        </span>
        <p className="text-[13px] font-semibold tracking-[0.08em] text-[#e3b23c]">{code}</p>
        <h1 className="text-[34px] leading-[1.08] font-bold tracking-[-0.03em] sm:text-[44px]">{title}</h1>
        <p className="text-[15px] leading-relaxed text-[#c3cde0] sm:text-[17px]">{description}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-3">{actions}</div>
        {detail && <p className="mt-2 font-mono text-xs text-[#8d9bb5]">{detail}</p>}
      </div>
    </main>
  );
}
