/**
 * Problemáticas escolares ("/admin/problematicas"), igual al mockup:
 *  - Antetítulo "Coordinación, control escolar y tutorías", título grande y
 *    el botón "Nuevo caso".
 *  - Filtros en píldoras: área (`?area=`), "Asignados a mí" (`?mios=1`) y
 *    búsqueda por folio, título o alumno (`?q=`, formulario GET).
 *  - Tablero de tres columnas (Abiertos · En seguimiento · Resueltos) con
 *    tarjetas que se elevan al pasar el cursor; los urgentes con contorno rojo.
 *  - Detección temprana: alumnos con señales de riesgo y el acceso para
 *    abrirles un caso.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search, Sparkles } from "lucide-react";

import { CaseCard, RiskAlerts } from "@/components/admin/admin-parts";
import { EmptyNote, LargeTitle, SectionCard } from "@/components/portal/ui/primitives";
import { CASE_CATEGORIES, CASE_CATEGORY_ORDER } from "@/config/cases";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getCases, getRiskAlerts } from "@/services/admin";
import type { CaseCategory, CaseStatus } from "@/types/cases";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Problemáticas · Administrativo" };

interface PageProps {
  searchParams: Promise<{ area?: string; mios?: string; q?: string }>;
}

/** Quita acentos y pasa a minúsculas para comparar textos. */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** URL de la página con los filtros indicados. */
function listHref(filters: { area?: string; mine: boolean; q: string }): string {
  const params = new URLSearchParams();
  if (filters.area) params.set("area", filters.area);
  if (filters.mine) params.set("mios", "1");
  if (filters.q) params.set("q", filters.q);
  const query = params.toString();
  return query ? `/admin/problematicas?${query}` : "/admin/problematicas";
}

/** Columnas del tablero. */
const COLUMNS: { status: CaseStatus; label: string }[] = [
  { status: "abierto", label: "Abiertos" },
  { status: "en-seguimiento", label: "En seguimiento" },
  { status: "resuelto", label: "Resueltos" },
];

/** Píldora de filtro (activa en tinta oscura). */
const PILL = "st-press flex h-8 items-center rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap";

export default async function AdminCasesPage({ searchParams }: PageProps) {
  const { area, mios, q = "" } = await searchParams;
  const user = await requireRole("admin");
  const category = CASE_CATEGORY_ORDER.find((c) => c === area) as CaseCategory | undefined;
  const mine = mios === "1";
  const query = normalize(q.trim());

  const [allCases, alerts] = await Promise.all([getCases(), getRiskAlerts()]);
  const filtered = allCases.filter(
    (v) =>
      (!category || v.case.category === category) &&
      (!mine || v.case.assigneeCode === user.code) &&
      (!query || [v.case.id, v.case.title, v.studentName ?? "", v.case.studentCode ?? ""].some((f) => normalize(f).includes(query))),
  );
  const chips = [{ id: undefined, label: "Todas las áreas" }, ...CASE_CATEGORY_ORDER.map((c) => ({ id: c, label: CASE_CATEGORIES[c].title }))];

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-5">
      <LargeTitle
        eyebrow="Coordinación, control escolar y tutorías"
        title="Problemáticas"
        className="mb-0"
        actions={
          <Link href="/admin/problematicas/nuevo" className="st-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-primary px-3.5 text-sm font-semibold text-primary-foreground">
            <Plus className="size-4" aria-hidden /> Nuevo caso
          </Link>
        }
      />

      {/* --- Filtros --- */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Filtrar casos" className="-mx-4 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:px-0.5">
          <ul className="flex w-max gap-2">
            {chips.map((chip) => (
              <li key={chip.id ?? "all"}>
                <Link
                  href={listHref({ area: chip.id, mine, q })}
                  aria-current={category === chip.id ? "page" : undefined}
                  className={cn(PILL, category === chip.id ? "bg-[var(--st-ink)] text-background" : "bg-card shadow-[0_0_0_0.5px_var(--border)] hover:bg-foreground/[0.04]")}
                >
                  {chip.label}
                </Link>
              </li>
            ))}
            {/* "Asignados a mí": alterna `?mios=1` */}
            <li>
              <Link
                href={listHref({ area: category, mine: !mine, q })}
                aria-pressed={mine}
                className={cn(PILL, mine ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary hover:bg-primary/15")}
              >
                Asignados a mí
              </Link>
            </li>
          </ul>
        </nav>
        {/* Búsqueda: formulario GET, funciona también sin JavaScript */}
        <form action="/admin/problematicas" role="search" className="flex h-8 w-full items-center gap-2 rounded-[9px] bg-foreground/[0.06] px-2.5 text-[13px] focus-within:ring-2 focus-within:ring-ring/50 lg:w-64">
          {category && <input type="hidden" name="area" value={category} />}
          {mine && <input type="hidden" name="mios" value="1" />}
          <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <input name="q" type="search" defaultValue={q} placeholder="Folio, título o alumno" aria-label="Buscar casos" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" />
        </form>
      </div>

      {/* --- Tablero por estado --- */}
      <div className="grid items-start gap-4 md:grid-cols-3">
        {COLUMNS.map(({ status, label }) => {
          const list = filtered.filter((v) => v.case.status === status);
          return (
            <section key={status} aria-label={label} className="flex flex-col gap-2.5 rounded-2xl bg-foreground/[0.035] p-3">
              <h2 className="flex items-center justify-between px-1 pt-0.5 pb-1 text-sm font-semibold">
                {label}
                <span className="text-[13px] font-normal text-muted-foreground tabular-nums">{list.length}</span>
              </h2>
              {list.length === 0 ? (
                <p className="px-1 py-6 text-center text-[13px] text-muted-foreground">Sin casos</p>
              ) : (
                <div className="st-stagger flex flex-col gap-2.5">
                  {list.map((v) => (
                    <CaseCard key={v.case.id} view={v} />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* --- Detección temprana --- */}
      <SectionCard title="Detección temprana" bodyClassName="border-t border-border pb-1">
        {alerts.length === 0 ? <EmptyNote icon={Sparkles} title="Sin alumnos en riesgo" /> : <RiskAlerts alerts={alerts} />}
      </SectionCard>
    </div>
  );
}
