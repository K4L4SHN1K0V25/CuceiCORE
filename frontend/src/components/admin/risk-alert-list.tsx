/**
 * Lista de "Detección temprana": alumnos con señales de riesgo académico.
 *
 * Cada alumno muestra sus motivos y una acción: si ya tiene un caso activo,
 * enlaza a él; si no, abre el formulario de caso nuevo con el alumno y el
 * área de tutorías ya elegidos.
 */
import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import type { RiskAlert } from "@/services/admin";

/** Alertas en lista; `limit` recorta la lista (el resto se resume al pie). */
export function RiskAlertList({ alerts, limit }: { alerts: RiskAlert[]; limit?: number }) {
  const shown = limit ? alerts.slice(0, limit) : alerts;
  return (
    <>
      <ul className="flex flex-col gap-3">
        {shown.map((a) => (
          <li key={a.studentCode} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">
                {a.studentName} <span className="font-mono text-xs text-muted-foreground">{a.studentCode}</span>
              </p>
              <ul className="mt-1 flex flex-col gap-0.5 text-xs text-muted-foreground">
                {a.reasons.map((r) => (
                  <li key={r}>• {r}</li>
                ))}
              </ul>
            </div>
            {a.openCaseId ? (
              <Link href={`/admin/problematicas/${a.openCaseId}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                {a.openCaseId} <ArrowRight />
              </Link>
            ) : (
              <Link
                href={`/admin/problematicas/nuevo?alumno=${a.studentCode}&area=tutorias&canal=deteccion`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Plus /> Abrir caso
              </Link>
            )}
          </li>
        ))}
      </ul>
      {limit && alerts.length > limit && (
        <p className="pt-2 text-xs text-muted-foreground">
          y {alerts.length - limit} {alerts.length - limit === 1 ? "alumno más" : "alumnos más"} en la sección de problemáticas.
        </p>
      )}
    </>
  );
}
