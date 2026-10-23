/**
 * Route Handler "GET /api/health": estado del servidor del frontend.
 *
 * Lo usan el `HEALTHCHECK` de Docker y la prueba de flujos para saber cuándo
 * la aplicación está lista. Es público (el proxy no protege `/api`) y no
 * expone datos de usuarios, solo:
 *  - `dataSource`: "api" (todos los datos salen de la API).
 *  - `backend`: URL de la API que usa este servidor.
 *  - `uptimeSeconds`: segundos desde que arrancó el proceso.
 * No consulta a la API: el frontend puede estar sano aunque la API no lo esté
 * (la API expone su propio `/api/v1/health`).
 *
 * @backend local — estado del propio frontend.
 */
import { backendBaseUrl } from "@/lib/api/client";

// Se evalúa en cada petición: el estado no debe quedar en la caché.
export const dynamic = "force-dynamic";

/** Responde 200 con el estado actual. */
export async function GET() {
  return Response.json(
    {
      status: "ok",
      dataSource: "api",
      backend: backendBaseUrl(),
      uptimeSeconds: Math.round(process.uptime()),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
