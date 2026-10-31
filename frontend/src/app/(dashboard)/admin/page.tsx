/**
 * Inicio del portal administrativo ("/admin"), diseño estilo Apple:
 *  - Saludo en título grande con el área y el calendario.
 *  - Indicadores (cifras que cuentan): por atender, en revisión, fuera de
 *    plazo y casos activos; cada uno lleva a su lista.
 *  - "Bandeja prioritaria": solicitudes activas, las más antiguas primero,
 *    con su pastilla de plazo.
 *  - "Actividad reciente" como línea de tiempo.
 *  - "Casos que requieren atención" (prioridad y responsable) y
 *    "Detección temprana" (alumnos en riesgo con acceso a abrir un caso).
 *  - "Resumen por trámite": barras apiladas activas / aprobadas / rechazadas
 *    que crecen al aparecer, con el tiempo promedio de respuesta.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, History, ShieldCheck, Sparkles } from "lucide-react";

import { CaseStatusChip, DeadlineChip, PRIORITY_TONE, RiskAlerts } from "@/components/admin/admin-parts";
import { CountUp } from "@/components/portal/ui/count-up";
import { Chip, EmptyNote, Row, RowList, SectionCard } from "@/components/portal/ui/primitives";
import { CASE_PRIORITY } from "@/config/cases";
import { requireRole } from "@/lib/auth/dal";
import { formatLongDate, formatRelative, minutesInTimeZone } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getCases, getRecentActivity, getRequestQueue, getRequestTypeStats, getRiskAlerts } from "@/services/admin";
import { getCurrentCalendar } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Inicio · Administrativo" };

/** Elementos por tarjeta. */
const QUEUE_LIMIT = 6;
const CASES_LIMIT = 5;
const ALERTS_LIMIT = 3;
const ACTIVITY_LIMIT = 7;

/** Saludo según la hora en Guadalajara. */
function greeting(minutes: number): string {
  if (minutes < 12 * 60) return "Buenos días";
  if (minutes < 19 * 60) return "Buenas tardes";
  return "Buenas noches";
}

export default async function AdminDashboardPage() {
  const user = await requireRole("admin");
  const now = new Date();
  const [queue, cases, typeStats, alerts, activity, calendar] = await Promise.all([
    getRequestQueue(),
    getCases(),
    getRequestTypeStats(),
    getRiskAlerts(),
    getRecentActivity(ACTIVITY_LIMIT),
    getCurrentCalendar(),
  ]);
  const activeCases = cases.filter((v) => v.case.status !== "resuelto");
  const pendingCount = queue.filter((v) => v.request.status === "enviada").length;
  const reviewCount = queue.length - pendingCount;
  const overdueCount = queue.filter((v) => v.overdue).length;
  const urgentCount = activeCases.filter((v) => v.case.priority === "urgente").length;
  // Tratamiento + nombre de pila ("Lic. Laura")
  const shortName = user.name.split(" ").slice(0, 2).join(" ");
  // Escala de la gráfica: el trámite con más solicitudes llena la barra
  const maxTotal = Math.max(1, ...typeStats.map((s) => s.active + s.approved + s.rejected));

  const stats = [
    { label: "Por atender", value: pendingCount, note: "Nadie las ha tomado", href: "/admin/solicitudes?filtro=pendientes", tone: "text-primary" },
    { label: "En revisión", value: reviewCount, note: "Esperan resolución", href: "/admin/solicitudes?filtro=pendientes", tone: "text-foreground" },
    { label: "Fuera de plazo", value: overdueCount, note: "Rebasaron su plazo", href: "/admin/solicitudes?filtro=vencer", tone: overdueCount ? "text-destructive" : "text-foreground" },
    { label: "Casos activos", value: activeCases.length, note: `${urgentCount} ${urgentCount === 1 ? "urgente" : "urgentes"}`, href: "/admin/problematicas", tone: "text-foreground" },
  ];

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-6">
      {/* --- Saludo --- */}
      <header>
        <p className="text-[13px] text-muted-foreground first-letter:uppercase">
          {formatLongDate(now)} · {user.department} · {calendar}
        </p>
        <h1 className="text-[32px] leading-[1.1] font-bold tracking-[-0.024em] sm:text-[34px]">
          {greeting(minutesInTimeZone(now))}, {shortName}
        </h1>
      </header>

      {/* --- Indicadores --- */}
      <div className="st-stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="st-surface st-lift st-press-lg flex flex-col gap-1.5 p-[18px]">
            <span className="text-[13px] text-muted-foreground">{s.label}</span>
            <CountUp value={s.value} className={cn("text-[34px] leading-none font-bold tracking-[-0.025em] tabular-nums", s.tone)} />
            <span className="text-[13px] text-muted-foreground">{s.note}</span>
          </Link>
        ))}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1.6fr_1fr]">
        {/* --- Bandeja prioritaria --- */}
        <SectionCard title="Bandeja prioritaria" action={{ href: "/admin/solicitudes?filtro=pendientes", label: "Ver todas" }} bodyClassName="pb-1.5">
          {queue.length === 0 ? (
            <EmptyNote icon={CheckCircle2} title="Bandeja al día" description="No hay solicitudes esperando resolución." />
          ) : (
            <RowList className="border-t border-border">
              {queue.slice(0, QUEUE_LIMIT).map((v) => (
                <Row
                  key={v.request.id}
                  href={`/admin/solicitudes/${v.request.id}`}
                  leading={<span aria-hidden className={cn("size-2 shrink-0 rounded-full", v.request.status === "enviada" ? "bg-primary" : "bg-transparent")} />}
                  title={<span className="block truncate">{v.typeTitle}</span>}
                  subtitle={
                    <span className="block truncate">
                      {v.studentName} · <span className="tabular-nums">{v.request.id}</span>
                    </span>
                  }
                  trailing={<DeadlineChip {...v} />}
                />
              ))}
            </RowList>
          )}
        </SectionCard>

        {/* --- Actividad reciente --- */}
        <SectionCard title="Actividad reciente" bodyClassName="px-5 pb-5">
          {activity.length === 0 ? (
            <EmptyNote icon={History} title="Sin movimientos" />
          ) : (
            <ol className="st-stagger relative flex flex-col gap-4 border-l border-border pl-5">
              {activity.map((a, i) => (
                <li key={i} className="relative">
                  <span aria-hidden className={cn("absolute top-1.5 -left-[25px] size-2 rounded-full ring-4 ring-card", i === 0 ? "bg-primary" : "bg-foreground/25")} />
                  <Link href={a.href} className="text-sm leading-snug hover:text-primary">
                    {a.text}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {a.by} · {formatRelative(a.at, now)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </SectionCard>

        {/* --- Casos que requieren atención --- */}
        <SectionCard title="Casos que requieren atención" action={{ href: "/admin/problematicas", label: "Problemáticas" }} bodyClassName="pb-1.5">
          {activeCases.length === 0 ? (
            <EmptyNote icon={ShieldCheck} title="Sin casos activos" description="Todos los casos están resueltos." />
          ) : (
            <RowList className="border-t border-border">
              {activeCases.slice(0, CASES_LIMIT).map((v) => (
                <Row
                  key={v.case.id}
                  href={`/admin/problematicas/${v.case.id}`}
                  title={<span className="line-clamp-2">{v.case.title}</span>}
                  subtitle={
                    <span className="block truncate">
                      <span className="tabular-nums">{v.case.id}</span> · {v.assigneeName ?? "Sin asignar"}
                      {v.overdue && <span className="font-semibold text-destructive"> · compromiso vencido</span>}
                    </span>
                  }
                  trailing={
                    <span className="flex flex-col items-end gap-1">
                      <Chip tone={PRIORITY_TONE[v.case.priority]}>{CASE_PRIORITY[v.case.priority].label}</Chip>
                      <CaseStatusChip status={v.case.status} />
                    </span>
                  }
                />
              ))}
            </RowList>
          )}
        </SectionCard>

        {/* --- Detección temprana --- */}
        <SectionCard title="Detección temprana" bodyClassName="border-t border-border pb-1">
          {alerts.length === 0 ? <EmptyNote icon={Sparkles} title="Sin alumnos en riesgo" /> : <RiskAlerts alerts={alerts} limit={ALERTS_LIMIT} />}
        </SectionCard>
      </div>

      {/* --- Resumen por trámite --- */}
      <SectionCard title="Resumen por trámite" bodyClassName="px-5 pb-5">
        <ul className="mb-4 flex flex-wrap gap-4 text-xs text-muted-foreground" aria-hidden>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-primary" /> Activas
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#1e7b4f] dark:bg-emerald-400" /> Aprobadas
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-[#b3261e]/70" /> Rechazadas
          </li>
        </ul>
        <ul className="flex flex-col gap-3">
          {typeStats.map((s, i) => {
            const total = s.active + s.approved + s.rejected;
            return (
              <li key={s.type} className="grid grid-cols-1 gap-1 sm:grid-cols-[14rem_1fr_7rem] sm:items-center sm:gap-4">
                <Link href={`/admin/solicitudes?tipo=${s.type}`} className="truncate text-[13px] font-medium hover:text-primary">
                  {s.title}
                </Link>
                {/* Barra apilada: crece desde la izquierda, escalonada por fila */}
                <span
                  role="img"
                  aria-label={`${s.title}: ${s.active} activas, ${s.approved} aprobadas, ${s.rejected} rechazadas`}
                  className="flex h-3 overflow-hidden rounded-full bg-foreground/[0.06]"
                >
                  <span className="st-grow-x flex h-full" style={{ width: `${(total / maxTotal) * 100}%`, animationDelay: `${120 + i * 50}ms` }}>
                    <span className="h-full bg-primary" style={{ flexGrow: s.active }} />
                    <span className="h-full bg-[#1e7b4f] dark:bg-emerald-400" style={{ flexGrow: s.approved }} />
                    <span className="h-full bg-[#b3261e]/70" style={{ flexGrow: s.rejected }} />
                  </span>
                </span>
                <span className="text-xs text-muted-foreground tabular-nums sm:text-right">
                  {total} · {s.averageDays === null ? "—" : `${s.averageDays.toFixed(1)} d. háb.`}
                </span>
              </li>
            );
          })}
        </ul>
      </SectionCard>
    </div>
  );
}
