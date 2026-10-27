/**
 * Tarjeta "Expediente del alumno" del portal administrativo.
 *
 * Resume lo que necesita saber quien atiende una solicitud o un caso: datos
 * de contacto, semestre, tutor, promedios, avance en créditos, materias
 * reprobadas pendientes, y enlaces a sus otras solicitudes y casos.
 */
import Link from "next/link";
import { AlertTriangle, Mail } from "lucide-react";

import { CaseStatusBadge, RequestStatusBadge } from "@/components/shared/status-badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatGrade } from "@/lib/format";
import type { AdminCaseView, AdminRequestView, StudentSnapshot } from "@/services/admin";

interface StudentSnapshotCardProps {
  snapshot: StudentSnapshot;
  /** Otras solicitudes del alumno (se excluye la que se está viendo). */
  requests: AdminRequestView[];
  /** Casos del alumno (se excluye el que se está viendo). */
  cases: AdminCaseView[];
}

/** Datos escolares, indicadores y relaciones del alumno. */
export function StudentSnapshotCard({ snapshot: s, requests, cases }: StudentSnapshotCardProps) {
  // Sin créditos requeridos (dato incompleto) la división daría NaN/Infinity
  const creditsPct = s.requiredCredits ? (s.approvedCredits / s.requiredCredits) * 100 : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Expediente del alumno</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        <div>
          <p className="font-medium">{s.name}</p>
          <p className="font-mono text-xs text-muted-foreground">{s.code}</p>
          {s.email && (
            <a href={`mailto:${s.email}`} className="mt-1 flex min-w-0 items-center gap-1 text-xs text-primary [overflow-wrap:anywhere] hover:underline">
              <Mail className="size-3 shrink-0" aria-hidden /> <span className="min-w-0 [overflow-wrap:anywhere]">{s.email}</span>
            </a>
          )}
        </div>

        {s.profile ? (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-xs">
            <dt className="text-muted-foreground">Semestre</dt>
            <dd>
              {s.profile.currentSemester}.º · ingreso {s.profile.admissionCalendar}
            </dd>
            <dt className="text-muted-foreground">Situación</dt>
            <dd>{s.profile.status}</dd>
            <dt className="text-muted-foreground">Tutor</dt>
            <dd>{s.profile.tutor}</dd>
          </dl>
        ) : (
          // Los compañeros ficticios solo tienen nombre y grupos inscritos.
          <p className="text-xs text-muted-foreground">Sin expediente escolar detallado en la simulación.</p>
        )}

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-muted/60 p-2">
            <p className="font-heading text-lg font-semibold tabular-nums">{formatGrade(s.generalAverage)}</p>
            <p className="text-xs text-muted-foreground">Promedio general</p>
          </div>
          <div className="rounded-lg bg-muted/60 p-2">
            <p className="font-heading text-lg font-semibold tabular-nums">{formatGrade(s.semesterAverage)}</p>
            <p className="text-xs text-muted-foreground">Semestre actual</p>
          </div>
          <div className="rounded-lg bg-muted/60 p-2">
            <p className="font-heading text-lg font-semibold tabular-nums">{s.enrolledCount}</p>
            <p className="text-xs text-muted-foreground">Grupos inscritos</p>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Créditos aprobados</span>
            <span className="tabular-nums">
              {s.approvedCredits} / {s.requiredCredits}
            </span>
          </div>
          <Progress value={creditsPct} aria-label="Avance en créditos" />
        </div>

        {s.failedPending.length > 0 && (
          <p className="flex gap-2 rounded-md bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            Reprobada sin acreditar: {s.failedPending.join(", ")}
          </p>
        )}

        {requests.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">Otras solicitudes</p>
            {requests.map((v) => (
              <Link
                key={v.request.id}
                href={`/admin/solicitudes/${v.request.id}`}
                className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs hover:bg-muted/60"
              >
                <span className="truncate">
                  <span className="font-mono">{v.request.id}</span> · {v.typeTitle}
                </span>
                <RequestStatusBadge status={v.request.status} />
              </Link>
            ))}
          </div>
        )}

        {cases.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">Casos de seguimiento</p>
            {cases.map((v) => (
              <Link
                key={v.case.id}
                href={`/admin/problematicas/${v.case.id}`}
                className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs hover:bg-muted/60"
              >
                <span className="truncate">
                  <span className="font-mono">{v.case.id}</span> · {v.case.title}
                </span>
                <CaseStatusBadge status={v.case.status} />
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
