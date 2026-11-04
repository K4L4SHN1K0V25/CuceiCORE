/**
 * Route Handler "GET /api/colegiatura/[id]/comprobante": orden de pago o
 * comprobante de colegiatura en PDF.
 *
 * Proxy de `GET /me/tuition/{id}/receipt` (como `/api/tramites/[id]/comprobante`):
 * el token viaja desde aquí, tomado de la cookie `httpOnly`, y la API responde
 * 404 si la orden no es del alumno de la sesión.
 *
 * El proxy de Next no protege las rutas `/api`, así que la sesión se verifica aquí mismo.
 */
import { ApiError, apiRequest } from "@/lib/api/client";
import { readSession } from "@/lib/auth/session";

/**
 * Descarga el PDF: 401 sin sesión y 404 si la orden no existe o es de otra persona.
 *
 * @backend student.tuitionReceipt
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await readSession())) return new Response("No autorizado", { status: 401 });
  const { id } = await params;
  try {
    const response = await apiRequest("student.tuitionReceipt", { params: { orderId: id }, raw: true });
    return new Response(response.body, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": response.headers.get("content-disposition") ?? `attachment; filename="colegiatura-${id}.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error; // API caída: error 500 real, no un falso 404
    if (error.status === 401) return new Response("No autorizado", { status: 401 });
    return new Response("Orden no encontrada", { status: 404 });
  }
}
