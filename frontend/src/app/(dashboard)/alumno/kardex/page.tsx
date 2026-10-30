/**
 * "Kardex y promedios" ("/alumno/kardex"), igual al mockup:
 *  - Título grande con carrera e ingreso; acción "Solicitar kardex certificado".
 *  - Indicadores (cifras que cuentan) y una gráfica con el promedio de cada
 *    calendario: las barras crecen al aparecer y el más reciente va en dorado.
 *  - Control segmentado por calendario (el indicador se desliza): una tabla
 *    a la vez, con tipo (ordinario / extraordinario) y calificación por rango.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { BookMarked } from "lucide-react";

import { CountUp } from "@/components/portal/ui/count-up";
import { Chip, EmptyNote, LargeTitle } from "@/components/portal/ui/primitives";
import { SegmentPanel, Segmented } from "@/components/portal/ui/segmented";
import { requireRole } from "@/lib/auth/dal";
import { formatGrade } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getKardexView, getStudentProfile } from "@/services/student";

// Título de la pestaña del navegador para esta página.
export const metadata: Metadata = { title: "Kardex y promedios" };

/** Color de la calificación por rango: excelente, buena, suficiente o no acreditada. */
function gradeTone(grade: number) {
  if (grade >= 90) return "text-[#17633f] dark:text-emerald-300";
  if (grade >= 80) return "text-foreground";
  if (grade >= 60) return "text-[#8a4a00] dark:text-amber-300";
  return "text-[#9a2019] dark:text-red-300";
}

/** Piso de la gráfica: las barras arrancan en 50 para que las diferencias se noten. */
const CHART_FLOOR = 50;

/** Indicador con cifra grande que cuenta. */
function Stat({ label, value, decimals = 1, suffix }: { label: string; value: number | null; decimals?: number; suffix?: string }) {
  return (
    <div className="st-surface flex flex-col gap-1 px-[18px] py-4">
      <p className="text-[13px] text-muted-foreground">{label}</p>
      <p className="text-[30px] leading-tight font-bold tracking-[-0.025em] tabular-nums">
        {value === null ? "—" : <CountUp value={value} decimals={decimals} />}
        {suffix && <span className="text-[15px] font-medium tracking-normal text-muted-foreground"> {suffix}</span>}
      </p>
    </div>
  );
}

/** Resumen académico, gráfica por calendario e historial (uno a la vez). */
export default async function StudentKardexPage() {
  await requireRole("alumno");
  const [profile, kardex] = await Promise.all([getStudentProfile(), getKardexView()]);
  const calendars = kardex.calendars;
  const latest = calendars.at(-1);

  return (
    <>
      <LargeTitle
        eyebrow={`${profile?.career ?? ""} · Ingreso ${profile?.admissionCalendar ?? "—"}`}
        title="Kardex y promedios"
        actions={
          <Link
            href="/alumno/tramites/documentos?tipo=kardex-certificado"
            className="st-press inline-flex h-[34px] items-center rounded-[9px] bg-primary/10 px-3.5 text-[13px] font-semibold text-primary hover:bg-primary/15"
          >
            Solicitar kardex certificado
          </Link>
        }
      />

      {/* --- Indicadores + gráfica --- */}
      <div className="st-stagger mb-5 grid grid-cols-2 gap-3 lg:grid-cols-[repeat(3,minmax(0,1fr))_1.6fr]">
        <Stat label="Promedio general" value={kardex.generalAverage} />
        <Stat label={`Último semestre${latest ? ` (${latest.calendar})` : ""}`} value={latest?.average ?? null} />
        <Stat label="Créditos" value={kardex.approvedCredits} decimals={0} suffix={`de ${kardex.requiredCredits}`} />
        <div className="st-surface flex flex-col gap-2 px-[18px] py-3.5">
          <p className="text-[13px] text-muted-foreground">Promedio por calendario</p>
          <div
            role="img"
            aria-label={`Promedios: ${calendars.map((c) => `${c.calendar} ${formatGrade(c.average)}`).join(", ")}`}
            className="flex h-[92px] items-stretch gap-2.5"
          >
            {calendars.map((c, i) => (
              <div key={c.calendar} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <span className="text-[11px] font-semibold tabular-nums">{formatGrade(c.average)}</span>
                {/* Pista que ocupa el espacio libre; la barra va anclada abajo con altura proporcional
                    a lo que el promedio supera el piso, y crece con retraso escalonado */}
                <span className="relative w-full flex-1">
                  <span
                    className={cn(
                      "st-grow-y absolute inset-x-0 bottom-0 rounded-[5px]",
                      i === calendars.length - 1 ? "bg-highlight" : "bg-[#1f5fad] dark:bg-[#5b8fd6]",
                    )}
                    style={{
                      height: `${Math.max(8, (((c.average ?? CHART_FLOOR) - CHART_FLOOR) / (100 - CHART_FLOOR)) * 100)}%`,
                      animationDelay: `${150 + i * 70}ms`,
                    }}
                  />
                </span>
                <span className="text-[10px] text-muted-foreground">{c.calendar}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {calendars.length === 0 ? (
        <div className="st-surface">
          <EmptyNote icon={BookMarked} title="Tu kardex está vacío" description="Aquí aparecerán tus materias cursadas." />
        </div>
      ) : (
        <Segmented
          label="Calendario"
          defaultValue={latest!.calendar}
          items={calendars.map((c) => ({ value: c.calendar, label: c.calendar }))}
        >
          {calendars.map(({ calendar, rows, average }) => (
            <SegmentPanel key={calendar} value={calendar}>
              <div className="st-surface overflow-x-auto">
                <table className="w-full min-w-[30rem] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted-foreground">
                      <th className="px-[18px] py-2.5 font-semibold">Materia</th>
                      <th className="py-2.5 font-semibold">Créditos</th>
                      <th className="py-2.5 font-semibold">Tipo</th>
                      <th className="px-[18px] py-2.5 text-right font-semibold">Calificación</th>
                    </tr>
                  </thead>
                  <tbody className="st-stagger">
                    {rows.map(({ entry, course, passed }) => (
                      <tr key={`${entry.courseKey}-${entry.type}`} className="border-t border-border">
                        <td className="px-[18px] py-[11px]">
                          {course.name}
                          <span className="ml-2 font-mono text-[11px] text-muted-foreground">{course.key}</span>
                        </td>
                        <td className="py-[11px] tabular-nums">{course.credits}</td>
                        <td className="py-[11px]">
                          {entry.type === "extraordinario" ? (
                            <Chip tone="amber">Extraordinario</Chip>
                          ) : !passed ? (
                            <Chip tone="red">Ordinario · no acreditada</Chip>
                          ) : (
                            <span className="text-[13px] text-muted-foreground">Ordinario</span>
                          )}
                        </td>
                        <td className={cn("px-[18px] py-[11px] text-right font-semibold tabular-nums", gradeTone(entry.grade))}>{entry.grade}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border">
                      <td className="px-[18px] py-3 text-[13px] text-muted-foreground" colSpan={3}>
                        Promedio del calendario {calendar}
                      </td>
                      <td className="px-[18px] py-3 text-right font-semibold tabular-nums">{formatGrade(average)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </SegmentPanel>
          ))}
        </Segmented>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        {kardex.approvedCount} materias acreditadas · {kardex.pendingFailedCount} por acreditar. Verde 90–100, ámbar 60–79, rojo = no acreditada (menor a 60).
      </p>
    </>
  );
}
