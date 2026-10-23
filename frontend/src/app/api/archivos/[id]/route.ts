/**
 * Route Handler "GET /api/archivos/[id]": descarga de archivos.
 *
 * Es un proxy de `GET /files/{fileId}` de la API, que aplica el control de
 * acceso (plantillas: cualquiera con sesión; material: profesor y alumnos
 * del grupo; entregas: el alumno y su profesor; documentos: el alumno y el
 * personal administrativo). El navegador nunca habla con la API: el token
 * viaja desde aquí, tomado de la cookie `httpOnly`.
 *
 * El proxy de Next no protege las rutas `/api`, así que la sesión se verifica aquí mismo.
 */
import { ApiError, apiRequest } from "@/lib/api/client";
import { readSession } from "@/lib/auth/session";

/** Encabezados de la respuesta de la API que se reenvían al navegador. */
const FORWARDED_HEADERS = ["content-type", "content-disposition", "cache-control"];

/**
 * Descarga un archivo por id: 401 sin sesión, 404 si no existe o si el
 * usuario no tiene permiso (la API no revela que el archivo exista).
 *
 * @backend files.download
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await readSession())) return new Response("No autorizado", { status: 401 });
  const { id } = await params;
  try {
    const response = await apiRequest("files.download", { params: { fileId: id }, raw: true });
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
