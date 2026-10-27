"use client";

/**
 * Tabla de alumnos de todos los grupos del profesor, con filtros en el
 * navegador (sin volver a pedir datos al servidor):
 *  - Buscador por nombre o código (ignora acentos y mayúsculas).
 *  - Selector de grupo.
 *  - "Solo en riesgo": promedio reprobatorio o actividades faltantes.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PASSING_GRADE } from "@/lib/academic";
import { formatGrade } from "@/lib/format";
import { cn } from "@/lib/utils";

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
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre o código"
            className="pl-8"
            aria-label="Buscar alumnos"
          />
        </div>
        <NativeSelect value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="Filtrar por grupo">
          <NativeSelectOption value="">Todos los grupos</NativeSelectOption>
          {groups.map((g) => (
            <NativeSelectOption key={g.id} value={g.id}>
              {g.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyRisk} onChange={(e) => setOnlyRisk(e.target.checked)} className="size-4 accent-primary" />
          Solo en riesgo
        </label>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {visible.length} de {rows.length} registros
      </p>

      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Alumno</TableHead>
              <TableHead>Grupo</TableHead>
              <TableHead className="text-right">Evaluado</TableHead>
              <TableHead className="text-right">Promedio</TableHead>
              <TableHead>Seguimiento</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((r) => (
              <TableRow key={`${r.groupId}-${r.code}`}>
                {/* El nombre pasa a dos líneas en vez de empujar las demás columnas fuera de vista */}
                <TableCell className="max-w-56 min-w-40 whitespace-normal">
                  <span className="block font-medium [overflow-wrap:anywhere]">{r.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">{r.code}</span>
                </TableCell>
                <TableCell>
                  <Link href={`/profesor/clases/${r.groupId}?tab=alumnos`} className="text-sm hover:underline">
                    {r.groupLabel}
                  </Link>
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.gradedWeight} %</TableCell>
                <TableCell
                  className={cn(
                    "text-right font-medium tabular-nums",
                    r.average !== null && r.average < PASSING_GRADE && "text-destructive",
                  )}
                >
                  {formatGrade(r.average)}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {r.missingCount > 0 && (
                      <Badge className="border-transparent bg-destructive/10 text-destructive">
                        {r.missingCount} {r.missingCount === 1 ? "faltante" : "faltantes"}
                      </Badge>
                    )}
                    {r.lateCount > 0 && (
                      <Badge className="border-transparent bg-amber-500/15 text-amber-800 dark:text-amber-300">{r.lateCount} con retraso</Badge>
                    )}
                    {r.missingCount === 0 && r.lateCount === 0 && <span className="text-xs text-muted-foreground">Al corriente</span>}
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {visible.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                  Sin coincidencias.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
