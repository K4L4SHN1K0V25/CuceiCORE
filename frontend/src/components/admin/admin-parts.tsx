/**
 * Piezas visuales del portal administrativo (diseño estilo Apple, igual a
 * los mockups "Solicitudes" y "Problemáticas").
 *
 *  - `DeadlineChip` / `RequestStatusChip`: pastillas de plazo y de estado.
 *  - `CaseCard`: tarjeta de un caso en el tablero por estado (urgente con
 *    contorno rojo; resueltos con su solución).
 *  - `RiskAlerts`: alumnos con señales de riesgo y el acceso para abrirles un
 *    caso (o ir al que ya tienen).
 *  - `StudentFile`: expediente del alumno (indicadores que cuentan, créditos
 *    con barra que crece, otras solicitudes y casos).
 * Todas son de servidor y solo presentan datos de `services/admin.ts`.
 */
import Link from "next/link";
import { ArrowRight, Mail, Plus, TriangleAlert } from "lucide-react";

import { CountUp } from "@/components/portal/ui/count-up";
import { Chip, ProgressBar, SectionCard, type ChipTone } from "@/components/portal/ui/primitives";
import { CASE_PRIORITY, CASE_STATUS } from "@/config/cases";
import { REQUEST_STATUS } from "@/config/request-types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminCaseView, AdminRequestView, RiskAlert, StudentSnapshot } from "@/services/admin";
import type { CasePriority } from "@/types/cases";
import type { RequestStatus } from "@/types/requests";

/* ------------------------------------------------------------ Solicitudes */

/** Color de la pastilla de cada estado de solicitud. */
export const REQUEST_TONE: Record<RequestStatus, ChipTone> = {
  enviada: "neutral",
  "en-revision": "blue",
  aprobada: "green",
  rechazada: "red",
  cancelada: "neutral",
};

/** Pastilla con el estado de una solicitud. */
export function RequestStatusChip({ status }: { status: RequestStatus }) {
  return <Chip tone={REQUEST_TONE[status]}>{REQUEST_STATUS[status].label}</Chip>;
}

type DeadlineView = Pick<AdminRequestView, "isActive" | "businessDays" | "processingDays" | "overdue">;

/**
 * Avance respecto al plazo del trámite: "Fuera de plazo" en rojo, "Vence hoy"
 * o "Quedan N días" (ámbar en el último día) y, si ya se cerró, en cuánto.
 */
export function DeadlineChip({ isActive, businessDays, processingDays, overdue }: DeadlineView) {
  if (!isActive) {
    return <span className="text-xs text-muted-foreground">{businessDays === 0 ? "Cerrada el mismo día" : `Cerrada en ${businessDays} d. háb.`}</span>;
  }
  if (overdue) return <Chip tone="red">Fuera de plazo</Chip>;
  // El día hábil en curso cuenta: una solicitud de hoy está en su "día 1"
  const left = processingDays - (businessDays + 1);
  if (left <= 0) return <Chip tone="amber">Vence hoy</Chip>;
  return <Chip tone={left === 1 ? "amber" : "neutral"}>{left === 1 ? "Queda 1 día" : `Quedan ${left} días`}</Chip>;
}

/* ------------------------------------------------------------------ Casos */

/** Color de la pastilla de cada prioridad (urgente rojo, alta ámbar, media azul, baja gris). */
export const PRIORITY_TONE: Record<CasePriority, ChipTone> = {
  urgente: "red",
  alta: "amber",
  media: "blue",
  baja: "neutral",
};

/** Tarjeta de un caso en el tablero por estado. */
export function CaseCard({ view }: { view: AdminCaseView }) {
  const { case: c, studentName, assigneeName, overdue } = view;
  return (
    <Link
      href={`/admin/problematicas/${c.id}`}
      className={cn(
        "st-surface st-lift st-press-lg flex flex-col gap-2 rounded-xl p-3.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        // Urgente: contorno rojo para que salte a la vista
        c.priority === "urgente" && c.status !== "resuelto" && "shadow-[0_0_0_1.5px_rgb(179_38_30/45%)]",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground tabular-nums">{c.id}</span>
        <Chip tone={PRIORITY_TONE[c.priority]}>{CASE_PRIORITY[c.priority].label}</Chip>
      </span>
      <span className="text-sm leading-[1.35] font-semibold">{c.title}</span>
      {c.status === "resuelto" && c.resolution ? (
        <span className="line-clamp-2 text-xs leading-[1.45] text-muted-foreground">{c.resolution}</span>
      ) : (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {studentName && <span className="truncate">{studentName}</span>}
          <span className={cn(!assigneeName && "text-[#8a4a00] dark:text-amber-300")}>{assigneeName ?? "Sin asignar"}</span>
          {c.dueAt && <span className={cn("tabular-nums", overdue && "font-semibold text-destructive")}>{overdue ? "Vencido" : formatDate(c.dueAt)}</span>}
        </span>
      )}
    </Link>
  );
}

/** Rótulo de estado de un caso. */
export function CaseStatusChip({ status }: { status: AdminCaseView["case"]["status"] }) {
  const tone: ChipTone = status === "resuelto" ? "green" : status === "en-seguimiento" ? "blue" : "neutral";
  return <Chip tone={tone}>{CASE_STATUS[status].label}</Chip>;
}

/* --------------------------------------------------------- Detección temprana */

/** Alumnos en riesgo con su acceso al caso (o para abrirlo). */
export function RiskAlerts({ alerts, limit }: { alerts: RiskAlert[]; limit?: number }) {
  const shown = limit ? alerts.slice(0, limit) : alerts;
  return (
    <ul className="st-stagger">
      {shown.map((a, i) => (
        <li key={a.studentCode} className={cn("flex items-start gap-3 px-5 py-3", i > 0 && "border-t border-border")}>
          <span aria-hidden className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#b25e00]/12 text-[#8a4a00] dark:bg-amber-400/15 dark:text-amber-300">
            <TriangleAlert className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              {a.studentName} <span className="ml-1 text-xs font-normal text-muted-foreground tabular-nums">{a.studentCode}</span>
            </p>
            <ul className="mt-0.5 text-[13px] text-muted-foreground">
              {a.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          {a.openCaseId ? (
            <Link href={`/admin/problematicas/${a.openCaseId}`} className="st-press inline-flex shrink-0 items-center gap-1 rounded-full bg-foreground/[0.06] px-3 py-1.5 text-xs font-semibold">
              {a.openCaseId} <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          ) : (
            <Link
              href={`/admin/problematicas/nuevo?alumno=${a.studentCode}&area=tutorias&canal=deteccion`}
              className="st-press inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15"
            >
              <Plus className="size-3.5" aria-hidden /> Abrir caso
            </Link>
          )}
        </li>
      ))}
      {limit && alerts.length > limit && (
        <li className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
          y {alerts.length - limit} {alerts.length - limit === 1 ? "alumno más" : "alumnos más"} en Problemáticas.
        </li>
      )}
    </ul>
  );
}

/* ------------------------------------------------------------- Expediente */

/** Expediente del alumno con sus otras solicitudes y casos. */
export function StudentFile({ snapshot: s, requests, cases }: { snapshot: StudentSnapshot; requests: AdminRequestView[]; cases: AdminCaseView[] }) {
  // Sin créditos requeridos (dato incompleto) la división daría NaN
  const creditsPct = s.requiredCredits ? (s.approvedCredits / s.requiredCredits) * 100 : 0;
  const stat = "text-[22px] leading-none font-bold tracking-[-0.02em] tabular-nums";

  return (
    <SectionCard title="Expediente" bodyClassName="flex flex-col gap-4 px-5 pb-5">
      <div>
        <p className="text-[15px] font-semibold">{s.name}</p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {s.code}
          {s.profile && ` · ${s.profile.currentSemester}.º semestre · ${s.profile.status} · tutor: ${s.profile.tutor}`}
        </p>
        {s.email && (
          <a href={`mailto:${s.email}`} className="mt-1 inline-flex max-w-full items-center gap-1 text-xs text-primary hover:underline">
            <Mail className="size-3 shrink-0" aria-hidden /> <span className="[overflow-wrap:anywhere]">{s.email}</span>
          </a>
        )}
      </div>
      {/* Indicadores: cuentan hasta su valor */}
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          { label: "General", value: s.generalAverage, decimals: 1 },
          { label: "Semestre", value: s.semesterAverage, decimals: 1 },
          { label: "Grupos", value: s.enrolledCount, decimals: 0 },
        ].map(({ label, value, decimals }) => (
          <div key={label} className="rounded-xl bg-foreground/[0.04] px-2 py-2.5">
            <p className={stat}>{value === null ? "—" : <CountUp value={value} decimals={decimals} />}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="flex justify-between text-xs">
          <span className="text-muted-foreground">Créditos</span>
          <span className="tabular-nums">
            {s.approvedCredits} / {s.requiredCredits}
          </span>
        </p>
        <ProgressBar value={creditsPct} label="Avance en créditos" />
      </div>
      {s.failedPending.length > 0 && (
        <p className="flex gap-2 rounded-xl bg-[#b25e00]/10 px-3 py-2 text-xs text-[#8a4a00] dark:text-amber-300">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          Reprobada sin acreditar: {s.failedPending.join(", ")}
        </p>
      )}
      {requests.length > 0 && (
        <div className="flex flex-col">
          <p className="pb-1 text-[11px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">Otras solicitudes</p>
          {requests.map((v) => (
            <Link key={v.request.id} href={`/admin/solicitudes/${v.request.id}`} className="flex items-center justify-between gap-2 border-t border-border py-2 text-[13px] hover:text-primary">
              <span className="truncate">{v.typeTitle}</span>
              <RequestStatusChip status={v.request.status} />
            </Link>
          ))}
        </div>
      )}
      {cases.length > 0 && (
        <div className="flex flex-col">
          <p className="pb-1 text-[11px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">Casos</p>
          {cases.map((v) => (
            <Link key={v.case.id} href={`/admin/problematicas/${v.case.id}`} className="flex items-center justify-between gap-2 border-t border-border py-2 text-[13px] hover:text-primary">
              <span className="truncate">{v.case.title}</span>
              <CaseStatusChip status={v.case.status} />
            </Link>
          ))}
        </div>
      )}
    </SectionCard>
  );
}
