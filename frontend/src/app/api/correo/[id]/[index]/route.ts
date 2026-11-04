/**
 * Route Handler "GET /api/correo/[id]/[index]": descarga un adjunto del correo.
 *
 * Proxy de `GET /mail/{id}/files/{index}`: la API solo lo entrega a quien envió
 * o recibió el correo. El token viaja desde aquí, tomado de la cookie `httpOnly`.
 * El proxy de Next no protege las rutas `/api`, así que la sesión se verifica aquí mismo.
 */
import { ApiError, apiRequest } from "@/lib/api/client";
import { readSession } from "@/lib/auth/session";

/** Encabezados de la respuesta de la API que se reenvían al navegador. */
const FORWARDED_HEADERS = ["content-type", "content-disposition", "cache-control"];

/**
 * Descarga un adjunto: 401 sin sesión, 404 si no existe o no hay permiso.
 *
 * @backend mail.file
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; index: string }> }) {
  if (!(await readSession())) return new Response("No autorizado", { status: 401 });
  const { id, index } = await params;
  try {
    const response = await apiRequest("mail.file", { params: { mailId: id, index }, raw: true });
    const headers = new Headers();
    for (const name of FORWARDED_HEADERS) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(response.body, { headers });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error; // API caída: error 500 real, no un falso 404
    if (error.status === 401) return new Response("No autorizado", { status: 401 });
    return new Response("Archivo no encontrado", { status: 404 });
  }
}
