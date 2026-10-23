/**
 * Bienvenida de los inicios (alumno, profesor, administrativo): banda azul
 * marino con la retícula de plano de ingeniería y el león animado.
 *
 * Sustituye a PageHeader solo en las páginas de inicio: es el momento de
 * "marca" del portal; el resto de las páginas conserva el encabezado simple
 * para no cansar la vista en el uso diario.
 *
 * `dark` aplica la paleta oscura solo dentro de la banda, así se ve igual en
 * tema claro y oscuro. El <h1> conserva la jerarquía de la página.
 */
import { LionMark } from "@/components/brand/lion-mark";

interface WelcomeHeroProps {
  title: string;
  description?: string;
}

export function WelcomeHero({ title, description }: WelcomeHeroProps) {
  return (
    <section className="dark bg-blueprint relative mb-6 overflow-hidden rounded-xl px-6 py-7 text-foreground sm:px-8">
      <div className="relative max-w-[calc(100%-6rem)] sm:max-w-[calc(100%-9rem)]">
        <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 text-sm text-muted-foreground sm:text-base">{description}</p>}
        {/* Filete dorado: firma visual de la marca */}
        <span aria-hidden className="mt-4 block h-1 w-12 rounded-full bg-highlight" />
      </div>
      {/* León a la derecha, centrado verticalmente */}
      <LionMark animated className="absolute top-1/2 right-6 size-20 -translate-y-1/2 sm:right-8 sm:size-28" />
    </section>
  );
}
