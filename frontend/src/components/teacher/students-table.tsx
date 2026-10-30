"use client";

/**
 * Alumnos de todos los grupos del profesor como lista agrupada (avatar,
 * grupo, seguimiento y promedio), con filtros en el navegador (sin volver a
 * pedir datos al servidor):
 *  - Buscador por nombre o código (ignora acentos y mayúsculas).
 *  - Selector de grupo.
 *  - "Solo en riesgo" (interruptor estilo iOS): promedio reprobatorio o
 *    actividades faltantes.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { PASSING_GRADE } from "@/lib/academic";
import { formatGrade } from "@/lib/format";
import { cn, getInitials } from "@/lib/utils";

/** Fila serializable que recibe la tabla desde el Server Component. */
export interface StudentTableRow {
  code: string;
  name: string;
  groupId: string;
  /** "Inteligencia Artificial · D03" */
  groupLabel: string;
  average: number | null;
  gradedWeight: number;
  missingCount: number;
  lateCount: number;
}

/** Quita acentos y pasa a minúsculas para comparar textos. */
const normalize = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** ¿El alumno necesita atención? */
const atRisk = (r: StudentTableRow) => (r.average !== null && r.average < PASSING_GRADE) || r.missingCount > 0;

/** Tabla filtrable de alumnos. */
export function StudentsTable({ rows, groups }: { rows: StudentTableRow[]; groups: { id: string; label: string }[] }) {
  const [query, setQuery] = useState("");
  const [groupId, setGroupId] = useState("");
  const [onlyRisk, setOnlyRisk] = useState(false);

  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return rows.filter(
      (r) =>
        (!q || normalize(r.name).includes(q) || r.code.includes(q)) &&
        (!groupId || r.groupId === groupId) &&
        (!onlyRisk || atRisk(r)),
    );
  }, [rows, query, groupId, onlyRisk]);

  return (
    <div className="flex flex-col gap-4">
      {/* --- Filtros: búsqueda, grupo e interruptor "Solo en riesgo" --- */}
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex h-9 min-w-56 flex-1 items-center gap-2 rounded-[10px] bg-foreground/[0.06] px-3 text-sm focus-within:ring-2 focus-within:ring-ring/50">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre o código"
            aria-label="Buscar alumnos"
            className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
          />
        </label>
        <NativeSelect value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Filtrar por grupo">
          <NativeSelectOption value="">Todos los grupos</NativeSelectOption>
          {groups.map((g) => (
            <NativeSelectOption key={g.id} value={g.id}>
              {g.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {/* Interruptor estilo iOS: la perilla se desliza con resorte */}
        <label className="flex cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" role="switch" checked={onlyRisk} onChange={(e) => setOnlyRisk(e.target.checked)} className="peer sr-only" />
          <span
            aria-hidden
            className="relative h-[26px] w-[44px] rounded-full bg-foreground/[0.15] transition-colors peer-checked:bg-[#1e7b4f] peer-focus-visible:ring-2 peer-focus-visible:ring-ring/60 after:absolute after:top-[3px] after:left-[3px] after:size-5 after:rounded-full after:bg-white after:shadow-[0_2px_4px_rgb(0_0_0/20%)] after:transition-transform after:duration-500 after:ease-[var(--ease-spring)] peer-checked:after:translate-x-[18px]"
          />
          Solo en riesgo
        </label>
      </div>
      <p className="text-[13px] text-muted-foreground" aria-live="polite">
        {visible.length} de {rows.length} registros
      </p>

      {/* --- Lista agrupada --- */}
      <ul className="st-surface st-stagger overflow-hidden py-1.5">
        {visible.map((r, i) => (
          <li key={`${r.groupId}-${r.code}`} className={cn("flex flex-wrap items-center gap-x-3.5 gap-y-1 px-5 py-3 sm:flex-nowrap", i > 0 && "border-t border-border")}>
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
              {getInitials(r.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold [overflow-wrap:anywhere]">{r.name}</span>
              <span className="text-[13px] text-muted-foreground">
                <span className="tabular-nums">{r.code}</span> ·{" "}
                <Link href={`/profesor/clases/${r.groupId}?tab=alumnos`} className="hover:text-primary hover:underline">
                  {r.groupLabel}
                </Link>
              </span>
            </span>
            <span className="flex flex-wrap gap-1.5 pl-[3.125rem] sm:pl-0">
              {r.missingCount > 0 && (
                <span className="rounded-full bg-[#b3261e]/10 px-2.5 py-[3px] text-xs font-semibold text-[#9a2019] dark:text-red-300">
                  {r.missingCount} {r.missingCount === 1 ? "faltante" : "faltantes"}
                </span>
              )}
              {r.lateCount > 0 && (
                <span className="rounded-full bg-[#b25e00]/12 px-2.5 py-[3px] text-xs font-semibold text-[#8a4a00] dark:text-amber-300">{r.lateCount} con retraso</span>
              )}
              {r.missingCount === 0 && r.lateCount === 0 && <span className="text-xs text-muted-foreground">Al corriente</span>}
            </span>
            <span className="text-right">
              <span className={cn("block text-[20px] leading-none font-bold tabular-nums", r.average !== null && r.average < PASSING_GRADE && "text-destructive")}>
                {formatGrade(r.average)}
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">{r.gradedWeight} % evaluado</span>
            </span>
          </li>
        ))}
        {visible.length === 0 && <li className="px-5 py-10 text-center text-sm text-muted-foreground">Sin coincidencias.</li>}
      </ul>
    </div>
  );
}
