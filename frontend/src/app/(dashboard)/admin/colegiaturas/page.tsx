/**
 * Colegiaturas ("/admin/colegiaturas"): el administrativo define importes y
 * fecha límite, emite las órdenes y atiende cada una: concilia pagos, registra
 * pagos en ventanilla, da prórrogas y condona. Lo que requiere conciliación y
 * lo vencido aparece primero.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Search, Wallet } from "lucide-react";

import { GenerateOrdersButton, OrderActions, TuitionPeriodForm } from "@/components/admin/tuition-parts";
import { Chip, EmptyNote, LargeTitle, SectionCard } from "@/components/portal/ui/primitives";
import { Input } from "@/components/ui/input";
import { formatDueDate, PAYMENT_METHODS, tuitionStatus } from "@/config/tuition";
import { requireRole } from "@/lib/auth/dal";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getAdminTuition } from "@/services/admin";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Colegiaturas · Administrativo" };

interface PageProps {
  searchParams: Promise<{ estado?: string; q?: string }>;
}

/** Filtros por estado: valor en la URL y etiqueta. */
const FILTERS = [
  ["", "Todas"],
  ["por-conciliar", "Por conciliar"],
  ["vencida", "Vencidas"],
  ["pendiente", "Por pagar"],
  ["pagada", "Pagadas"],
  ["condonada", "Condonadas"],
] as const;

export default async function AdminTuitionPage({ searchParams }: PageProps) {
  await requireRole("admin");
  const { estado = "", q = "" } = await searchParams;
  const { calendar, period, defaults, stats, orders } = await getAdminTuition(estado, q);
  const tiles = [
    ["Recaudado", formatCurrency(stats.collected), `${stats.paid} de ${stats.total} pagadas`],
    ["Por cobrar", formatCurrency(stats.outstanding), `${stats.pending} por pagar`],
    ["Por conciliar", String(stats.toReconcile), "Pagos reportados"],
    ["Vencidas", String(stats.overdue), `${stats.waived} condonadas`],
  ];

  return (
    <div className="mx-auto flex max-w-[72rem] flex-col gap-5">
      <LargeTitle eyebrow={`Calendario ${calendar} · ${stats.total} órdenes`} title="Colegiaturas" className="mb-0" actions={period && <GenerateOrdersButton missing={stats.missing} />} />

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, value, hint]) => (
          <div key={label} className="st-surface flex flex-col gap-0.5 p-4">
            <dt className="text-[13px] text-muted-foreground">{label}</dt>
            <dd className="text-2xl font-bold tracking-[-0.02em] tabular-nums">{value}</dd>
            <dd className="text-xs text-muted-foreground">{hint}</dd>
          </div>
        ))}
      </dl>

      <SectionCard title="Importes y fecha límite" bodyClassName="px-5 pb-5">
        <p className="mb-3 text-[13px] text-muted-foreground">
          Sugeridos: arancel oficial 2026 de licenciatura de la UdeG. Al guardar, las órdenes sin pagar toman los importes y la fecha, salvo las que ya tienen una prórroga.
        </p>
        <TuitionPeriodForm tuitionAmount={period?.tuitionAmount ?? defaults.tuitionAmount} hologramAmount={period?.hologramAmount ?? defaults.hologramAmount} dueOn={period?.dueOn ?? ""} />
      </SectionCard>

      <SectionCard title="Órdenes de pago" bodyClassName="border-t border-border">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <nav aria-label="Filtrar por estado" className="flex flex-wrap gap-1.5">
            {FILTERS.map(([value, label]) => {
              const params = new URLSearchParams({ ...(value && { estado: value }), ...(q && { q }) }).toString();
              return (
                <Link
                  prefetch={false}
                  key={value}
                  href={`/admin/colegiaturas${params ? `?${params}` : ""}`}
                  aria-current={estado === value ? "page" : undefined}
                  className={cn("rounded-full px-3 py-1 text-[13px] font-medium", estado === value ? "bg-[var(--st-ink)] text-background" : "bg-foreground/[0.06] hover:bg-foreground/[0.1]")}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
          <form className="relative w-full sm:w-64">
            {estado && <input type="hidden" name="estado" value={estado} />}
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input name="q" defaultValue={q} placeholder="Nombre, código o folio" aria-label="Buscar orden" className="pl-8" />
          </form>
        </div>
        {orders.length === 0 ? (
          <EmptyNote icon={Wallet} title="Sin órdenes" description={period ? "Nada coincide con el filtro, o aún no se emiten las órdenes." : "Define los importes y la fecha límite para emitir las órdenes."} />
        ) : (
          <ul className="divide-y divide-border border-t border-border">
            {orders.map((order) => {
              const status = tuitionStatus(order);
              return (
                <li key={order.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                      {order.studentName} <Chip tone={status.tone}>{status.label}</Chip>
                    </p>
                    <p className="text-[13px] text-muted-foreground tabular-nums">
                      {order.studentCode} · {order.id} · {formatCurrency(order.total)}
                      {order.extras.length > 0 && ` (${order.extras.length} ${order.extras.length === 1 ? "trámite" : "trámites"})`}
                      {order.reportedAmount !== null ? ` · reportó ${formatCurrency(order.reportedAmount)}` : order.balance > 0 && order.balance !== order.total && ` · saldo ${formatCurrency(order.balance)}`} · vence {formatDueDate(order.dueOn)}
                      {order.method && ` · ${PAYMENT_METHODS[order.method].label}`}
                    </p>
                  </div>
                  <OrderActions orderId={order.id} status={order.status} dueOn={order.dueOn} studentName={order.studentName} />
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <p className="text-xs text-muted-foreground">Simulación: el proceso real de conciliación es interno de la Universidad y aquí no se mueve dinero.</p>
    </div>
  );
}
