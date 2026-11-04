/**
 * "Colegiatura" ("/alumno/colegiatura"): la orden de pago del calendario en
 * curso. En la UdeG no hay mensualidades: se paga matrícula y holograma por
 * calendario. Muestra el importe, la fecha límite, la referencia, la forma de
 * pago, los movimientos y los pagos de calendarios anteriores. Los trámites con
 * costo aparecen como extras y cambian el saldo al pedirlos o cancelarlos.
 */
import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { FileDown, Wallet } from "lucide-react";

import { Chip, EmptyNote, LargeTitle, SectionCard } from "@/components/portal/ui/primitives";
import { TuitionPayForm } from "@/components/student/tuition-pay-form";
import { formatDueDate, PAYMENT_METHODS, tuitionStatus } from "@/config/tuition";
import { requireRole } from "@/lib/auth/dal";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { getTuition } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Colegiatura" };

export default async function TuitionPage() {
  await requireRole("alumno");
  const { calendar, current, previous } = await getTuition();

  return (
    <div className="mx-auto flex max-w-[60rem] flex-col gap-5">
      <LargeTitle eyebrow={`Calendario ${calendar}`} title="Colegiatura" className="mb-0" />

      {!current ? (
        <section className="st-surface">
          <EmptyNote icon={Wallet} title="Tu orden aún no está lista" description="Control Escolar la emite al inicio del calendario; te llegará un aviso." />
        </section>
      ) : (
        <>
          <section className="st-surface st-rise flex flex-col gap-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-[13px] text-muted-foreground tabular-nums">
                  {current.id} <Chip tone={tuitionStatus(current).tone}>{tuitionStatus(current).label}</Chip>
                </p>
                <p className="mt-1 text-[40px] leading-none font-bold tracking-[-0.03em] tabular-nums">
                  {formatCurrency(current.status === "pendiente" ? current.balance : (current.reportedAmount ?? current.total))}
                </p>
                <p className={current.overdue ? "mt-1 text-sm font-medium text-destructive" : "mt-1 text-sm text-muted-foreground"}>
                  {current.status === "pagada" || current.status === "condonada"
                    ? current.paidAt && `Registrado el ${formatDateTime(current.paidAt)}`
                    : current.extrasOnly
                      ? "Saldo de trámites: tu colegiatura ya está cubierta"
                      : `Fecha límite: ${formatDueDate(current.dueOn)}`}
                </p>
              </div>
              <a
                href={`/api/colegiatura/${current.id}/comprobante`}
                className="st-press inline-flex h-9 items-center gap-1.5 rounded-full bg-primary/10 px-4 text-[13px] font-semibold text-primary hover:bg-primary/15"
              >
                <FileDown className="size-4" aria-hidden /> {current.status === "pagada" || current.status === "condonada" ? "Comprobante" : "Orden de pago"}
              </a>
            </div>

            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 border-t border-border pt-4 text-sm">
              <dt className="text-muted-foreground">Matrícula</dt>
              <dd className="tabular-nums">{formatCurrency(current.tuitionAmount)}</dd>
              <dt className="text-muted-foreground">Holograma de credencial</dt>
              <dd className="tabular-nums">{formatCurrency(current.hologramAmount)}</dd>
              {current.extras.map((extra) => (
                <Fragment key={extra.requestId}>
                  <dt className="text-muted-foreground">
                    <Link href={`/alumno/tramites/${extra.requestId}`} className="hover:underline">
                      {extra.title}
                      {extra.copies > 1 && ` × ${extra.copies}`}
                    </Link>
                  </dt>
                  <dd className="tabular-nums">{formatCurrency(extra.amount)}</dd>
                </Fragment>
              ))}
              {current.total !== current.balance && (
                <>
                  <dt className="font-medium">Total</dt>
                  <dd className="font-medium tabular-nums">{formatCurrency(current.total)}</dd>
                </>
              )}
              {current.paidAmount > 0 && (
                <>
                  <dt className="text-muted-foreground">Pagado</dt>
                  <dd className="tabular-nums">{formatCurrency(current.paidAmount)}</dd>
                </>
              )}
              {current.waivedAmount > 0 && (
                <>
                  <dt className="text-muted-foreground">Condonado</dt>
                  <dd className="tabular-nums">{formatCurrency(current.waivedAmount)}</dd>
                </>
              )}
              {current.credit > 0 && (
                <>
                  <dt className="text-muted-foreground">Saldo a favor</dt>
                  <dd className="tabular-nums">{formatCurrency(current.credit)}</dd>
                </>
              )}
              <dt className="text-muted-foreground">Referencia</dt>
              <dd className="font-mono text-xs [overflow-wrap:anywhere]">{current.paymentReference}</dd>
              {current.method && (
                <>
                  <dt className="text-muted-foreground">Forma de pago</dt>
                  <dd>{PAYMENT_METHODS[current.method].label}</dd>
                </>
              )}
            </dl>

            {current.overdue && (
              <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
                Tu colegiatura está vencida: no podrás agendar materias hasta pagarla. Si necesitas más tiempo, acude a Control Escolar para pedir una prórroga.
              </p>
            )}
            {current.status === "por-conciliar" && <p className="rounded-xl bg-primary/10 p-3 text-sm">Reportaste tu pago. Control Escolar lo está conciliando con el banco; te avisará por la campana.</p>}
            {current.status === "pendiente" && <TuitionPayForm total={current.balance} />}
            {(current.status === "pendiente" || current.status === "por-conciliar") && (
              <Link href="/alumno/tramites/nuevo?tipo=condonacion" className="text-[13px] font-medium text-primary hover:underline">
                ¿No puedes cubrirla? Solicita una condonación
              </Link>
            )}
          </section>

          <SectionCard title="Movimientos" bodyClassName="border-t border-border">
            <ul className="divide-y divide-border">
              {current.history.map((event, i) => (
                <li key={i} className="flex flex-col gap-0.5 px-5 py-3 text-sm">
                  <span className="font-medium">{event.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(event.at)} · {event.by}
                  </span>
                  {event.note && <span className="[overflow-wrap:anywhere] text-[13px]">{event.note}</span>}
                </li>
              ))}
            </ul>
          </SectionCard>
        </>
      )}

      {previous.length > 0 && (
        <SectionCard title="Calendarios anteriores" bodyClassName="border-t border-border">
          <ul className="divide-y divide-border">
            {previous.map((order) => (
              <li key={order.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span>
                  {order.calendar} · {formatCurrency(order.total)}
                </span>
                <Chip tone={tuitionStatus(order).tone}>{tuitionStatus(order).label}</Chip>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      <p className="text-xs text-muted-foreground">Los trámites con costo que pidas en el calendario se suman a esta orden; si cancelas uno o te lo rechazan, deja de cobrarse. Importes del tabulador de aranceles 2026 de la UdeG para licenciatura. Los pagos de este portal son simulados: no se realiza ningún cargo real.</p>
    </div>
  );
}
