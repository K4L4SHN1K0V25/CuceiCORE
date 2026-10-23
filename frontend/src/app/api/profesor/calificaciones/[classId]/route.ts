/**
 * Route Handler "GET /api/profesor/calificaciones/[classId]": exporta la
 * libreta de calificaciones de un grupo en CSV (se abre en Excel).
 *
 * Es un proxy de `GET /teaching/classes/{classId}/gradebook.csv` de la API,
 * que arma el CSV (UTF-8 con BOM) y solo lo entrega al profesor del grupo.
 * El proxy de Next no protege `/api`, así que la sesión se verifica aquí.
 */
import { ApiError, apiRequest } from "@/lib/api/client";
import { readSession } from "@/lib/auth/session";

/**
 * Descarga el CSV: 401 sin sesión o sin rol de profesor, 404 si el grupo no es del profesor.
 *
 * @backend teacher.gradebookCsv
 */
export async function GET(_request: Request, { params }: { params: Promise<{ classId: string }> }) {
  const session = await readSession();
  if (!session?.roles.includes("profesor")) return new Response("No autorizado", { status: 401 });
  const { classId } = await params;
  try {
    const response = await apiRequest("teacher.gradebookCsv", { params: { classId }, raw: true });
    return new Response(response.body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": response.headers.get("content-disposition") ?? "attachment",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return new Response("Grupo no encontrado", { status: 404 });
    if (error instanceof ApiError && error.status === 401) return new Response("No autorizado", { status: 401 });
    throw error;
  }
}
