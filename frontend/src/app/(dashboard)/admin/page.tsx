/**
 * Página principal del portal administrativo ("/admin").
 *
 * Server Component que reúne en un solo vistazo:
 *  - Indicadores: solicitudes por atender, en revisión, fuera de plazo y
 *    casos activos (con cuántos son urgentes).
 *  - Bandeja prioritaria: solicitudes activas, las más antiguas primero.
 *  - Casos que requieren atención, ordenados por prioridad.
 *  - Resumen por tipo de trámite (activas, aprobadas, rechazadas y tiempo
 *    promedio de respuesta).
 *  - Detección temprana de alumnos en riesgo.
 *  - Actividad reciente en solicitudes y casos.
 * Los datos se leen de `services/admin.ts`.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, History, ShieldCheck } from "lucide-react";

import { WelcomeHero } from "@/components/brand/welcome-hero";
import { NoticeBoard } from "@/components/shared/notice-board";
import { CaseRow } from "@/components/admin/case-row";
import { RequestDeadline } from "@/components/admin/request-deadline";
import { RiskAlertList } from "@/components/admin/risk-alert-list";
import { EmptyState } from "@/components/shared/empty-state";
import { StatCard } from "@/components/shared/stat-card";
import { RequestStatusBadge } from "@/components/shared/status-badges";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getNotices } from "@/config/notices";
import { requireRole } from "@/lib/auth/dal";
import { getCurrentCalendar } from "@/services/student";
import { formatDateTime, formatLongDate, formatRelative } from "@/lib/format";
import { getCases, getRecentActivity, getRequestQueue, getRequestTypeStats, getRiskAlerts } from "@/services/admin";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Inicio · Administrativo" };

/** Número de elementos que se listan en cada tarjeta del inicio. */
const QUEUE_LIMIT = 6;
const CASES_LIMIT = 5;
const ALERTS_LIMIT = 3;
const ACTIVITY_LIMIT = 8;

/** Construye el panel con los datos de todas las solicitudes y casos. */
export default async function AdminDashboardPage() {
  const user = await requireRole("admin");
  const now = new Date();

  const queue = await getRequestQueue();
  const activeCases = (await getCases()).filter((v) => v.case.status !== "resuelto");
  const typeStats = await getRequestTypeStats();
  const alerts = await getRiskAlerts();
  const activity = await getRecentActivity(ACTIVITY_LIMIT);

  const pendingCount = queue.filter((v) => v.request.status === "enviada").length;
  const reviewCount = queue.length - pendingCount;
  const overdueCount = queue.filter((v) => v.overdue).length;
  const urgentCount = activeCases.filter((v) => v.case.priority === "urgente").length;
  const unassignedCount = activeCases.filter((v) => !v.case.assigneeCode).length;
  // Tratamiento + nombre de pila para el saludo ("Lic. Laura", "Mtro. Jorge").
  const shortName = user.name.split(" ").slice(0, 2).join(" ");

  return (
    <>
      {/* Bienvenida de marca (banda azul marino con el león) */}
      <WelcomeHero
        title={`Hola, ${shortName}`}
        description={`${formatLongDate(now)} · ${user.department} · Calendario ${(await getCurrentCalendar())}`}
      />

      {/* Avisos de la UdeG para este portal (calendario, trámites, materias) */}
      <NoticeBoard notices={getNotices("admin", now, 4)} now={now} className="mb-6" />

      {/* --- Indicadores --- */}
      <div className="stagger mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Por atender" value={String(pendingCount)} hint="Solicitudes que nadie ha tomado" />
        <StatCard label="En revisión" value={String(reviewCount)} hint="Esperan aprobación o rechazo" />
        <StatCard
          label="Fuera de plazo"
          value={String(overdueCount)}
          hint="Rebasaron los días hábiles del trámite"
        />
        <StatCard
          label="Casos activos"
          value={String(activeCases.length)}
          hint={`${urgentCount} ${urgentCount === 1 ? "urgente" : "urgentes"} · ${unassignedCount} sin asignar`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* --- Bandeja prioritaria --- */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Bandeja prioritaria</CardTitle>
            <CardAction>
              <Link href="/admin/solicitudes" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Todas las solicitudes <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="px-1">
            {queue.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="Bandeja al día" description="No hay solicitudes esperando resolución." />
            ) : (
              <ul>
                {queue.slice(0, QUEUE_LIMIT).map((v) => (
                  <li key={v.request.id}>
                    <Link
                      href={`/admin/solicitudes/${v.request.id}`}
                      className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {v.typeTitle} <span className="font-mono text-xs font-normal text-muted-foreground">{v.request.id}</span>
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {v.studentName} · {v.summary}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <RequestStatusBadge status={v.request.status} />
                        <RequestDeadline {...v} />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {queue.length > QUEUE_LIMIT && (
              <p className="px-3 pt-2 text-xs text-muted-foreground">
                y {queue.length - QUEUE_LIMIT} {queue.length - QUEUE_LIMIT === 1 ? "solicitud más" : "solicitudes más"} en la bandeja.
              </p>
            )}
          </CardContent>
        </Card>

        {/* --- Actividad reciente --- */}
        <Card>
          <CardHeader>
            <CardTitle>Actividad reciente</CardTitle>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <EmptyState icon={History} title="Sin movimientos" />
            ) : (
              <ol className="flex flex-col gap-3">
                {activity.map((a, i) => (
                  <li key={i}>
                    <Link href={a.href} className="tap-target block rounded-md text-sm hover:underline">
                      {a.text}
                    </Link>
                    <p className="text-xs text-muted-foreground" title={formatDateTime(a.at)}>
                      {a.by} · {formatRelative(a.at, now)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* --- Casos que requieren atención --- */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Casos que requieren atención</CardTitle>
            <CardAction>
              <Link href="/admin/problematicas" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Problemáticas <ArrowRight />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent>
            {activeCases.length === 0 ? (
              <EmptyState icon={ShieldCheck} title="Sin casos activos" description="Todos los casos están resueltos." />
            ) : (
              <div>
                {activeCases.slice(0, CASES_LIMIT).map((v) => (
                  <CaseRow key={v.case.id} view={v} now={now} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* --- Detección temprana --- */}
        <Card>
          <CardHeader>
            <CardTitle>Detección temprana</CardTitle>
          </CardHeader>
          <CardContent>
            {alerts.length === 0 ? (
              <EmptyState icon={AlertTriangle} title="Sin alumnos en riesgo" />
            ) : (
              <RiskAlertList alerts={alerts} limit={ALERTS_LIMIT} />
            )}
          </CardContent>
        </Card>

        {/* --- Resumen por trámite --- */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Resumen por trámite</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Trámite</TableHead>
                    <TableHead className="text-right">Activas</TableHead>
                    <TableHead className="text-right">Aprobadas</TableHead>
                    <TableHead className="text-right">Rechazadas</TableHead>
                    <TableHead className="text-right">Respuesta promedio</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {typeStats.map((s) => (
                    <TableRow key={s.type}>
                      <TableCell>
                        <Link href={`/admin/solicitudes?tipo=${s.type}`} className="tap-target font-medium hover:underline">
                          {s.title}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{s.active}</TableCell>
                      <TableCell className="text-right tabular-nums">{s.approved}</TableCell>
                      <TableCell className="text-right tabular-nums">{s.rejected}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {s.averageDays === null ? "—" : `${s.averageDays.toFixed(1)} días hábiles`}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
