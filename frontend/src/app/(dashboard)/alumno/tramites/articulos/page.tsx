/**
 * "Artículos" ("/alumno/tramites/articulos"): situación escolar del alumno y
 * solicitudes por artículo 33, 34 y 35 del Reglamento General de Evaluación y
 * Promoción de Alumnos.
 *
 *  - Arriba, la situación actual, en qué etapa va y qué materias adeuda.
 *  - Una tarjeta por artículo: cuándo aplica, quién decide y qué pasa. Solo se
 *    puede escribir la solicitud del artículo que corresponde a su etapa.
 *  - Abajo, el historial de cambios con quién los hizo y por qué.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Check, Info } from "lucide-react";

import { Chip, SectionCard } from "@/components/portal/ui/primitives";
import { ArticleRequestForm } from "@/components/student/article-request-form";
import { ARTICLE_INFO, STANDING_STAGES, STANDING_TONE } from "@/config/tuition";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getRequestCatalog, getStanding } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Artículos 33, 34 y 35" };

export default async function ArticlesPage() {
  await requireRole("alumno");
  const [standing, catalog] = await Promise.all([getStanding(), getRequestCatalog()]);
  const stage = STANDING_STAGES.findIndex((s) => s.status === standing.status);

  return (
    <div className="flex flex-col gap-5">
      {/* --- Situación actual --- */}
      <section className="st-surface st-rise flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[19px] font-semibold tracking-[-0.012em]">Tu situación escolar</h2>
          <Chip tone={STANDING_TONE[standing.status]}>{standing.status}</Chip>
        </div>
        <ol className="grid gap-2 sm:grid-cols-5">
          {STANDING_STAGES.map((s, i) => {
            const current = i === stage;
            return (
              <li
                key={s.status}
                aria-current={current ? "step" : undefined}
                className={cn("flex flex-col gap-0.5 rounded-xl px-3 py-2.5 text-[13px]", current ? "bg-primary/10" : "bg-foreground/[0.04]")}
              >
                <span className={cn("flex items-center gap-1 font-semibold", current && "text-primary")}>
                  {i < stage && <Check className="size-3.5 text-muted-foreground" aria-hidden />}
                  {s.status}
                </span>
                <span className="text-xs text-muted-foreground">{s.caption}</span>
              </li>
            );
          })}
        </ol>
        <p className="text-sm">
          {standing.owed.length > 0 ? (
            <>
              <strong>Materias que adeudas:</strong> {standing.owed.map((c) => `${c.name} (${c.key})`).join(", ")}
            </>
          ) : (
            "No adeudas materias reprobadas."
          )}
        </p>
      </section>

      {/* --- Un trámite por artículo --- */}
      <div className="grid items-start gap-5 lg:grid-cols-3">
        {standing.articles.map(({ type, block, activeRequestId }) => {
          const info = ARTICLE_INFO[type];
          return (
            <section key={type} className={cn("st-surface flex flex-col gap-3 p-5", block && "opacity-90")}>
              <h3 className="text-[17px] font-semibold tracking-[-0.01em]">{catalog[type].title}</h3>
              <dl className="flex flex-col gap-2 text-[13px]">
                <div>
                  <dt className="font-semibold">Cuándo aplica</dt>
                  <dd className="text-muted-foreground">{info.when}</dd>
                </div>
                <div>
                  <dt className="font-semibold">Quién decide</dt>
                  <dd className="text-muted-foreground">
                    {catalog[type].area} · responde en {catalog[type].processingDays} días hábiles
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">Qué sigue</dt>
                  <dd className="text-muted-foreground">{info.result}</dd>
                </div>
              </dl>
              {activeRequestId ? (
                <Link href={`/alumno/tramites/${activeRequestId}`} className="text-[13px] font-medium text-primary hover:underline">
                  Ver tu solicitud {activeRequestId}
                </Link>
              ) : block ? (
                <p className="flex gap-1.5 rounded-lg bg-foreground/[0.05] p-2.5 text-[13px]">
                  <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden /> {block}
                </p>
              ) : (
                <ArticleRequestForm type={type} placeholder={info.placeholder} />
              )}
            </section>
          );
        })}
      </div>

      {/* --- Historial --- */}
      {standing.history.length > 0 && (
        <SectionCard title="Historial" bodyClassName="border-t border-border">
          <ul className="divide-y divide-border">
            {standing.history.map((event, i) => (
              <li key={i} className="flex flex-col gap-0.5 px-5 py-3 text-sm">
                <span className="font-semibold">
                  {event.previousStatus} → {event.status}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(event.at)} · {event.by}
                  {event.requestId && ` · ${event.requestId}`}
                </span>
                <span className="[overflow-wrap:anywhere] text-[13px]">{event.note}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <p className="text-xs text-muted-foreground">
        Basado en el Reglamento General de Evaluación y Promoción de Alumnos de la UdeG. El procedimiento y los plazos de este portal son una simulación; la resolución oficial corresponde a las
        autoridades universitarias.
      </p>
    </div>
  );
}
