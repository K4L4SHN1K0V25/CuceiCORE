/**
 * Problemáticas escolares ("/admin/problematicas").
 *
 * Seguimiento de casos de control escolar, coordinación y tutorías.
 *  - Indicadores: activos, urgentes o de prioridad alta, sin asignar y con
 *    fecha compromiso vencida.
 *  - Filtros por URL: `?area=` (chips por área), `?mios=1` (solo los
 *    asignados al usuario en sesión) y `?q=` (folio, título o alumno).
 *  - Pestañas por estado: Abiertos, En seguimiento, Resueltos y Todos.
 *  - Detección temprana: alumnos con señales de riesgo académico, con acceso
 *    directo para abrirles un caso.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, CalendarX, Flame, Plus, Search, ShieldCheck, ShieldAlert, UserX } from "lucide-react";

import { CaseRow } from "@/components/admin/case-row";
import { RiskAlertList } from "@/components/admin/risk-alert-list";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CASE_CATEGORIES, CASE_CATEGORY_ORDER } from "@/config/cases";
import { requireRole } from "@/lib/auth/dal";
import { cn } from "@/lib/utils";
import { getCases, getRiskAlerts, type AdminCaseView } from "@/services/admin";
import type { CaseCategory } from "@/types/cases";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Problemáticas · Administrativo" };

interface PageProps {
  searchParams: Promise<{ area?: string; mios?: string; q?: string }>;
}

/** Quita acentos y pasa a minúsculas para comparar textos. */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Arma la URL de la página con los filtros indicados. */
function listHref(filters: { area?: string; mine: boolean; q: string }): string {
  const params = new URLSearchParams();
  if (filters.area) params.set("area", filters.area);
  if (filters.mine) params.set("mios", "1");
  if (filters.q) params.set("q", filters.q);
  const query = params.toString();
  return query ? `/admin/problematicas?${query}` : "/admin/problematicas";
}

/** Listado de casos con indicadores, filtros y detección temprana. */
export default async function AdminCasesPage({ searchParams }: PageProps) {
  const { area, mios, q = "" } = await searchParams;
  const user = await requireRole("admin");
  const now = new Date();

  const category = CASE_CATEGORY_ORDER.find((c) => c === area) as CaseCategory | undefined;
  const mine = mios === "1";
  const query = normalize(q.trim());

  const allCases = await getCases();
  const active = allCases.filter((v) => v.case.status !== "resuelto");
  const filtered = allCases.filter(
    (v) =>
      (!category || v.case.category === category) &&
      (!mine || v.case.assigneeCode === user.code) &&
      (!query || [v.case.id, v.case.title, v.studentName ?? "", v.case.studentCode ?? ""].some((f) => normalize(f).includes(query))),
  );
  const views: Record<string, AdminCaseView[]> = {
    abiertos: filtered.filter((v) => v.case.status === "abierto"),
    seguimiento: filtered.filter((v) => v.case.status === "en-seguimiento"),
    resueltos: filtered.filter((v) => v.case.status === "resuelto"),
    todos: filtered,
  };
  const labels: Record<keyof typeof views, string> = {
    abiertos: "Abiertos",
    seguimiento: "En seguimiento",
    resueltos: "Resueltos",
    todos: "Todos",
  };
  const alerts = await getRiskAlerts();

  // Chips de filtro: "Todas las áreas" + una por área.
  const chips = [{ id: undefined, label: "Todas las áreas" }, ...CASE_CATEGORY_ORDER.map((c) => ({ id: c, label: CASE_CATEGORIES[c].title }))];

  return (
    <>
      <PageHeader
        title="Problemáticas"
        description="Seguimiento de casos de control escolar, coordinación y tutorías."
        actions={
          <Link href="/admin/problematicas/nuevo" className={buttonVariants()}>
            <Plus /> Nuevo caso
          </Link>
        }
      />

      {/* --- Indicadores --- */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={ShieldAlert} label="Casos activos" value={String(active.length)} hint="Abiertos y en seguimiento" />
        <StatCard
          icon={Flame}
          label="Urgentes o prioridad alta"
          value={String(active.filter((v) => v.case.priority === "urgente" || v.case.priority === "alta").length)}
        />
        <StatCard icon={UserX} label="Sin asignar" value={String(active.filter((v) => !v.case.assigneeCode).length)} />
        <StatCard
          icon={CalendarX}
          label="Compromiso vencido"
          value={String(active.filter((v) => v.overdue).length)}
          hint="Pasó la fecha comprometida"
        />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <nav className="flex flex-wrap gap-2" aria-label="Filtrar casos">
          {chips.map((chip) => (
            <Link
              key={chip.id ?? "all"}
              href={listHref({ area: chip.id, mine, q })}
              aria-current={category === chip.id ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                category === chip.id ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {chip.label}
            </Link>
          ))}
          {/* Interruptor "Asignados a mí": alterna `?mios=1` */}
          <Link
            href={listHref({ area: category, mine: !mine, q })}
            aria-pressed={mine}
            className={cn(
              "rounded-full border border-dashed px-3 py-1 text-xs transition-colors",
              mine ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted",
            )}
          >
            Asignados a mí
          </Link>
        </nav>

        <form action="/admin/problematicas" className="flex gap-2" role="search">
          {category && <input type="hidden" name="area" value={category} />}
          {mine && <input type="hidden" name="mios" value="1" />}
          <Input name="q" defaultValue={q} placeholder="Folio, título o alumno" aria-label="Buscar casos" className="w-56" />
          <Button type="submit" variant="outline" size="icon" aria-label="Buscar">
            <Search />
          </Button>
        </form>
      </div>

      <Tabs defaultValue={views.abiertos.length > 0 ? "abiertos" : "seguimiento"} className="mb-8">
        <TabsList className="mb-4 flex-wrap">
          {Object.keys(views).map((key) => (
            <TabsTrigger key={key} value={key}>
              {labels[key]} ({views[key].length})
            </TabsTrigger>
          ))}
        </TabsList>
        {Object.keys(views).map((key) => (
          <TabsContent key={key} value={key}>
            {views[key].length === 0 ? (
              <EmptyState icon={ShieldCheck} title="Nada por aquí" description="No hay casos en esta vista." />
            ) : (
              <div className="rounded-xl border px-2">
                {views[key].map((v) => (
                  <CaseRow key={v.case.id} view={v} now={now} />
                ))}
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {/* --- Detección temprana --- */}
      <Card>
        <CardHeader>
          <CardTitle>Detección temprana</CardTitle>
          <CardDescription>
            Alumnos con promedio reprobatorio en alguna clase, actividades faltantes o materias reprobadas sin acreditar. Se
            calcula con las calificaciones que asientan los profesores.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {alerts.length === 0 ? (
            <EmptyState icon={AlertTriangle} title="Sin alumnos en riesgo" />
          ) : (
            <RiskAlertList alerts={alerts} />
          )}
        </CardContent>
      </Card>
    </>
  );
}
