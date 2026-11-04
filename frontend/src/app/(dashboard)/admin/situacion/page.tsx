/**
 * Situación escolar ("/admin/situacion"): alumnos que adeudan materias o no
 * están activos. El administrativo aplica lo que el alumno no solicita (la baja
 * al no acreditar, la baja administrativa por no pagar, el regreso a activo); lo
 * que sí solicita (artículos 33, 34 y 35) se resuelve en la bandeja de solicitudes.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { Scale } from "lucide-react";

import { StandingChange } from "@/components/admin/tuition-parts";
import { Chip, EmptyNote, LargeTitle, SectionCard } from "@/components/portal/ui/primitives";
import { STANDING_TONE } from "@/config/tuition";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTime } from "@/lib/format";
import { getAdminStanding } from "@/services/admin";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Situación escolar · Administrativo" };

export default async function AdminStandingPage() {
  await requireRole("admin");
  const rows = await getAdminStanding();

  return (
    <div className="mx-auto flex max-w-[60rem] flex-col gap-5">
      <LargeTitle
        eyebrow="Artículos 33, 34 y 35 del Reglamento de Evaluación y Promoción"
        title="Situación escolar"
        className="mb-0"
      />
      <p className="text-[13px] text-muted-foreground">
        Activo → Artículo 33 (repite la materia) → Baja artículo 33 → Artículo 34 (dictamen de la Comisión de Educación) → Baja artículo 35. Las solicitudes de los alumnos llegan a{" "}
        <Link href="/admin/solicitudes?categoria=articulo" className="font-medium text-primary hover:underline">
          Solicitudes
        </Link>
        ; al aprobarlas la situación cambia sola.
      </p>

      <SectionCard bodyClassName="">
        {rows.length === 0 ? (
          <EmptyNote icon={Scale} title="Todo en orden" description="Ningún alumno adeuda materias ni tiene una baja." />
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.code} className="flex flex-col gap-2 px-5 py-4">
                <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
                  {row.name} <Chip tone={STANDING_TONE[row.status]}>{row.status}</Chip>
                  <span className="text-[13px] font-normal text-muted-foreground tabular-nums">{row.code}</span>
                </p>
                <p className="text-[13px] text-muted-foreground">{row.owed.length > 0 ? `Adeuda: ${row.owed.map((c) => c.name).join(", ")}` : "No adeuda materias."}</p>
                {row.activeRequestId && (
                  <Link href={`/admin/solicitudes/${row.activeRequestId}`} className="text-[13px] font-medium text-primary hover:underline">
                    Solicitud pendiente: {row.activeRequestId}
                  </Link>
                )}
                {row.history[0] && (
                  <p className="text-xs text-muted-foreground">
                    Último cambio: {formatDateTime(row.history[0].at)} · {row.history[0].by} · {row.history[0].note}
                  </p>
                )}
                <StandingChange code={row.code} name={row.name} transitions={row.transitions} />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
