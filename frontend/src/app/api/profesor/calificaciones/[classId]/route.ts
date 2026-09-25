/**
 * Route Handler "GET /api/profesor/calificaciones/[classId]": exporta la
 * libreta de calificaciones de un grupo en CSV (se abre en Excel).
 *
 * Columnas: código, nombre, una por actividad (calificación o vacío),
 * puntos acumulados y promedio actual. Solo el profesor del grupo puede
 * descargarla; el proxy no protege `/api`, así que la sesión y el rol se
 * verifican aquí.
 */
import { readSession } from "@/lib/auth/session";
import { getGradebook } from "@/services/teacher";

/** Escapa un valor para CSV: comillas dobles alrededor y comillas internas duplicadas. */
function csvValue(value: string | number): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

/**
 * Genera el CSV de la libreta: 401 sin sesión o sin rol de profesor, 404 si
 * el grupo no es del profesor.
 *
 * @backend teacher.gradebookCsv
 */
export async function GET(_request: Request, { params }: { params: Promise<{ classId: string }> }) {
  const session = await readSession();
  if (!session?.roles.includes("profesor")) {
    return new Response("No autorizado", { status: 401 });
  }

  const { classId } = await params;
  const gradebook = getGradebook(session.code, classId);
  if (!gradebook) {
    return new Response("Grupo no encontrado", { status: 404 });
  }

  const { tasks, rows, course, group } = gradebook;
  const header = ["Código", "Nombre", ...tasks.map((t) => `${t.title} (${t.weight} %)`), "Puntos (sobre 100)", "Promedio actual"];
  const lines = rows.map((r) => [
    r.student.code,
    r.student.name,
    ...r.cells.map((c) => c.grade ?? ""),
    r.grades.earnedPoints.toFixed(1),
    r.grades.currentAverage === null ? "" : r.grades.currentAverage.toFixed(1),
  ]);

  // BOM UTF-8 al inicio para que Excel reconozca los acentos.
  const csv = "﻿" + [header, ...lines].map((line) => line.map(csvValue).join(",")).join("\r\n");
  const fileName = `Calificaciones_${course.key}_${group.section}_NRC${group.id}.csv`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
