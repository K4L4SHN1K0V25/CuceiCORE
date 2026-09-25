/**
 * Route Handler "GET /api/health": estado del servidor del frontend.
 *
 * Lo usan el `HEALTHCHECK` de Docker y la prueba de flujos para saber cuándo
 * la aplicación está lista. Es público (el proxy no protege `/api`) y no
 * expone datos de usuarios, solo:
 *  - `dataSource`: "mock" mientras los datos salen de la base simulada, o
 *    "api" si se configuró `BACKEND_API_URL`.
 *  - `persistence`: "archivo" si la base simulada se guarda en disco
 *    (`MOCK_DB_FILE`, en Docker) o "memoria" si se pierde al reiniciar.
 *  - `seededAt`: cuándo se sembraron los datos simulados que se están usando.
 *  - `uptimeSeconds`: segundos desde que arrancó el proceso.
 *
 * @backend local — estado del propio frontend; el backend expone su propio /health.
 */
import { backendBaseUrl } from "@/lib/api/client";
import { getDb } from "@/mocks/db";
import { snapshotPath } from "@/mocks/db/persistence";

// Se evalúa en cada petición: el estado no debe quedar en la caché.
export const dynamic = "force-dynamic";

/** Responde 200 con el estado actual. */
export async function GET() {
  return Response.json(
    {
      status: "ok",
      dataSource: backendBaseUrl() ? "api" : "mock",
      persistence: snapshotPath() ? "archivo" : "memoria",
      seededAt: getDb().seededAt,
      uptimeSeconds: Math.round(process.uptime()),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
