/**
 * Route Handler "GET /api/archivos/[id]": descarga de archivos.
 *
 * Sirve dos tipos de archivo:
 *  - Plantillas de documentos (`mocks/data/templates.ts`): cualquier usuario
 *    autenticado puede descargarlas.
 *  - Archivos subidos a la plataforma (`getDb().files`): material que el
 *    profesor adjunta a una tarea o archivos que entrega un alumno. Solo
 *    pueden descargarlos quienes tienen relación con la clase (ver
 *    `canDownload`).
 *
 * Responde con `Content-Disposition: attachment`, que indica al navegador
 * que descargue el archivo con su nombre original en lugar de mostrarlo.
 *
 * El proxy no protege las rutas `/api`, así que la sesión se verifica aquí mismo.
 */
import { readSession } from "@/lib/auth/session";
import { getDb, type StoredFile } from "@/mocks/db";
import { TEMPLATE_FILES } from "@/mocks/data/templates";

/** Encabezados comunes de una descarga privada. */
function downloadHeaders(name: string, mimeType: string, charset = false): HeadersInit {
  return {
    "Content-Type": charset ? `${mimeType}; charset=utf-8` : mimeType,
    // `filename*` con codificación UTF-8 permite acentos en el nombre del archivo.
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
    // Evita que proxies o el navegador almacenen una copia de un recurso privado.
    "Cache-Control": "private, no-store",
  };
}

/**
 * Reglas de acceso a un archivo subido:
 *  - Quien lo subió siempre puede descargarlo.
 *  - El profesor del grupo puede descargar el material y las entregas.
 *  - Los alumnos inscritos pueden descargar el material (no las entregas de otros).
 */
function canDownload(file: StoredFile, code: string): boolean {
  if (file.ownerCode === code) return true;
  const group = getDb().classes.find((g) => g.id === file.classId);
  if (!group) return false;
  if (group.professorCode === code) return true;
  return file.kind === "material" && group.studentCodes.includes(code);
}

/**
 * Descarga un archivo por id: 401 sin sesión, 404 si no existe o si el
 * usuario no tiene permiso (no se revela que el archivo exista).
 *
 * @backend files.download
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await readSession();
  if (!session) {
    return new Response("No autorizado", { status: 401 });
  }

  const { id } = await params;

  // 1) Plantillas estáticas.
  const template = TEMPLATE_FILES[id];
  if (template) {
    return new Response(template.content, { headers: downloadHeaders(template.name, template.mimeType, true) });
  }

  // 2) Archivos subidos. Si no hay permiso se responde 404 (y no 403) para no
  //    revelar que el archivo existe.
  const stored = getDb().files[id];
  if (!stored || !canDownload(stored, session.code)) {
    return new Response("Archivo no encontrado", { status: 404 });
  }
  // Se copia a un ArrayBuffer propio: `Response` acepta BufferSource sin ambigüedades de tipo.
  return new Response(stored.data.slice().buffer, { headers: downloadHeaders(stored.name, stored.mimeType) });
}
