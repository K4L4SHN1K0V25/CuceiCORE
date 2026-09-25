/**
 * Route Handler "GET /api/archivos/[id]": descarga de plantillas de documentos.
 *
 * Devuelve el contenido de la plantilla con el encabezado
 * `Content-Disposition: attachment`, que indica al navegador que la descargue
 * con su nombre original en lugar de mostrarla.
 *
 * Solo usuarios autenticados pueden descargar: el proxy no protege las rutas
 * `/api`, así que la sesión se verifica aquí mismo.
 */
import { readSession } from "@/lib/auth/session";
import { TEMPLATE_FILES } from "@/mocks/data/templates";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await readSession())) {
    return new Response("No autorizado", { status: 401 });
  }

  const { id } = await params;
  const file = TEMPLATE_FILES[id];
  if (!file) {
    return new Response("Archivo no encontrado", { status: 404 });
  }

  return new Response(file.content, {
    headers: {
      "Content-Type": `${file.mimeType}; charset=utf-8`,
      // `filename*` con codificación UTF-8 permite acentos en el nombre del archivo.
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      // Evita que proxies o el navegador almacenen una copia de un recurso privado.
      "Cache-Control": "private, no-store",
    },
  });
}
