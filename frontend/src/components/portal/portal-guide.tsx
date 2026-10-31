/**
 * Guía de un portal con diseño estilo Apple (alumno y administrativo):
 *  - Tarjeta marino "¿Es tu primera vez?" con el león y el botón del recorrido.
 *  - "Cómo hacer lo más común": tarjetas con pasos numerados y "Ir ahora".
 *  - "Qué hay en cada sección": lista estilo Ajustes con el ícono, la
 *    descripción y lo que se puede hacer en cada sección (aquí vive la ayuda
 *    que antes iba en un recuadro arriba de cada página).
 */
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { LionMark } from "@/components/brand/lion-mark";
import { StartTourButton } from "@/components/layout/guided-tour";
import { IconTile, LargeTitle, Row, RowList } from "@/components/portal/ui/primitives";
import { HOW_TO } from "@/config/guide";
import { NAVIGATION } from "@/config/navigation";
import type { Role } from "@/types/roles";

/** Colores de los cuadros de ícono, en el orden del menú. */
const TONES = ["bg-[#1f5fad]", "bg-[#6e4fc4]", "bg-[#b25e00]", "bg-[#1e7b4f]", "bg-[#0e7c86]", "bg-[#b3261e]", "bg-slate-600", "bg-[#0b1e3f]"];

export function PortalGuide({ role }: { role: Role }) {
  // La propia Guía no se describe a sí misma
  const sections = NAVIGATION[role].flatMap((s) => s.items).filter((item) => !item.href.endsWith("/guia"));

  return (
    <>
      <LargeTitle eyebrow="Todo lo que necesitas para empezar" title="Guía" />

      {/* --- Recorrido guiado --- */}
      <section className="st-rise relative mb-6 overflow-hidden rounded-[20px] bg-gradient-to-br from-[#16386e] to-[#0b1e3f] p-6 text-white sm:p-8">
        <LionMark className="absolute -right-8 -bottom-10 size-48 opacity-20" animated />
        <div className="relative max-w-md">
          <p className="text-xs font-semibold tracking-[0.08em] text-[#e3b23c]">¿ES TU PRIMERA VEZ?</p>
          <h2 className="mt-2 text-[24px] leading-tight font-bold tracking-[-0.02em]">Te mostramos dónde está cada cosa</h2>
          <p className="mt-2 text-sm text-white/80">Un recorrido corto por el menú, la búsqueda, el tema y tu cuenta. Puedes salir cuando quieras.</p>
          <div className="mt-5 [&_button]:rounded-full [&_button]:bg-[#e3b23c] [&_button]:text-[#2b1f04] [&_button]:hover:bg-[#ecc35a]">
            <StartTourButton />
          </div>
        </div>
      </section>

      {/* --- Tareas comunes --- */}
      <h2 className="mb-3 text-[19px] font-semibold tracking-[-0.012em]">Cómo hacer lo más común</h2>
      <div className="st-stagger mb-8 grid gap-4 md:grid-cols-2">
        {HOW_TO[role].map((task) => (
          <article key={task.title} className="st-surface flex flex-col gap-4 p-5">
            <h3 className="text-[17px] font-semibold tracking-[-0.01em]">{task.title}</h3>
            {/* Pasos numerados: se siguen en orden sin perderse */}
            <ol className="flex flex-col gap-2.5">
              {task.steps.map((stepText, i) => (
                <li key={stepText} className="flex gap-3 text-sm">
                  <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{stepText}</span>
                </li>
              ))}
            </ol>
            <Link href={task.href} className="st-press mt-auto inline-flex w-fit items-center gap-1 text-[13px] font-semibold text-primary">
              Ir ahora <ArrowRight className="size-4" aria-hidden />
            </Link>
          </article>
        ))}
      </div>

      {/* --- Secciones --- */}
      <h2 className="mb-3 text-[19px] font-semibold tracking-[-0.012em]">Qué hay en cada sección</h2>
      <section className="st-surface overflow-hidden py-1.5">
        <RowList>
          {sections.map(({ href, title, description, help, icon }, i) => (
            <Row
              key={href}
              href={href}
              leading={<IconTile icon={icon} className={TONES[i % TONES.length]!} />}
              title={title}
              subtitle={
                <>
                  {description}
                  <span className="mt-0.5 block text-xs text-foreground/75">{help.join(" · ")}</span>
                </>
              }
              chevron
              className="py-3.5"
            />
          ))}
        </RowList>
      </section>
    </>
  );
}
