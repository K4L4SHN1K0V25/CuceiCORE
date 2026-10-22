/**
 * Base de datos simulada del servidor.
 *
 * Guarda los datos que cambian durante el uso de la aplicación (clases,
 * tareas, entregas, avisos, solicitudes, casos de problemáticas y el
 * contenido de los archivos subidos):
 *  - Es COMPARTIDA entre todos los navegadores y usuarios: lo que un alumno
 *    entrega o solicita lo verán el profesor o el administrativo.
 *  - Se trabaja en memoria y, si `MOCK_DB_FILE` está definida (Docker), se
 *    guarda en ese archivo después de cada cambio (`saveDb`) y se recupera
 *    al arrancar (ver `persistence.ts`). Si el archivo no existe, se siembra
 *    con los datos de `mocks/data`.
 *
 * Vive dentro de `mocks/` junto con todas las semillas: al conectar el
 * backend, borrar la carpeta `mocks/` elimina todos los datos de prueba, y
 * cualquier función que aún dependa de ellos deja de compilar. Solo la leen
 * y escriben funciones etiquetadas con `@backend <endpoint>` (servicios,
 * Server Actions y Route Handlers); el catálogo de endpoints está en
 * `lib/api/endpoints.ts` y el contrato completo en `docs/PropuestaBACKEND.md`.
 *
 * La instancia se guarda en `globalThis` porque, en modo desarrollo, Next.js
 * recarga los módulos con cada cambio de código; `globalThis` sobrevive a
 * esas recargas.
 */
import "server-only";

import { buildCasesSeed, NEXT_CASE_NUMBER } from "@/mocks/data/cases";
import { CLASS_GROUPS } from "@/mocks/data/classes";
import { buildLmsSeed } from "@/mocks/data/lms";
import { buildRequestsSeed, NEXT_REQUEST_NUMBER } from "@/mocks/data/requests";
import { loadSnapshot, saveSnapshot } from "@/mocks/db/persistence";
import type { ClassGroup } from "@/types/academic";
import type { SchoolCase } from "@/types/cases";
import type { Announcement, FileAttachment, Submission, Task } from "@/types/lms";
import type { StudentRequest } from "@/types/requests";

/**
 * Archivo subido a la plataforma (material del profesor o entrega del
 * alumno) con su contenido en memoria. Los metadatos públicos
 * (`FileAttachment`) se copian a la tarea o a la entrega; el contenido solo
 * se sirve por la ruta protegida `/api/archivos/[id]`.
 */
export interface StoredFile extends FileAttachment {
  /** Bytes del archivo. */
  data: Uint8Array;
  /** Código de quien lo subió. */
  ownerCode: string;
  /** NRC de la clase a la que pertenece (define quién puede descargarlo). */
  classId: string;
  /**
   * - material: adjunto de una tarea; lo descargan el profesor y los alumnos del grupo.
   * - entrega: archivo de un alumno; lo descargan el propio alumno y el profesor del grupo.
   */
  kind: "material" | "entrega";
}

/** Colecciones mutables de la base de datos simulada. */
export interface MockDb {
  classes: ClassGroup[];
  tasks: Task[];
  submissions: Submission[];
  announcements: Announcement[];
  requests: StudentRequest[];
  /** Casos de problemáticas escolares que atiende el personal administrativo. */
  cases: SchoolCase[];
  /** Contenido de los archivos subidos, indexado por id. */
  files: Record<string, StoredFile>;
  /** Consecutivo para generar el siguiente folio de solicitud. */
  nextRequestNumber: number;
  /** Consecutivo para generar el siguiente folio de caso. */
  nextCaseNumber: number;
  /** Consecutivo para el NRC de las clases que crean los profesores. */
  nextClassNumber: number;
  /** Consecutivo para ids de tareas, avisos y archivos creados en la sesión. */
  nextId: number;
  /** Momento en que se sembraron los datos (útil para depurar). */
  seededAt: string;
}

/** Crea una base nueva a partir de las semillas (copias profundas, para no mutar las constantes). */
function createDb(): MockDb {
  const now = new Date();
  const lms = buildLmsSeed(now);
  return {
    classes: structuredClone([...CLASS_GROUPS]),
    tasks: lms.tasks,
    submissions: lms.submissions,
    announcements: lms.announcements,
    requests: buildRequestsSeed(now),
    cases: buildCasesSeed(now),
    files: {},
    nextRequestNumber: NEXT_REQUEST_NUMBER,
    nextCaseNumber: NEXT_CASE_NUMBER,
    // Los NRC sembrados son 2034xx y 2045xx; los nuevos empiezan en 209001.
    nextClassNumber: 209001,
    nextId: 1,
    seededAt: now.toISOString(),
  };
}

// Tipado de la propiedad que se agrega a `globalThis`.
const globalStore = globalThis as typeof globalThis & { __cuceicoreMockDb?: MockDb };

/**
 * Devuelve la instancia única de la base. En el primer acceso la recupera
 * del archivo de persistencia o, si no hay, la siembra y la guarda.
 */
export function getDb(): MockDb {
  if (!globalStore.__cuceicoreMockDb) {
    const saved = loadSnapshot();
    globalStore.__cuceicoreMockDb = saved ?? createDb();
    if (!saved) saveSnapshot(globalStore.__cuceicoreMockDb);
  }
  return globalStore.__cuceicoreMockDb;
}

/**
 * Guarda el estado actual en el archivo de persistencia (si está activa).
 * Las Server Actions la llaman después de cada cambio, antes de revalidar
 * las páginas.
 */
export function saveDb(): void {
  if (globalStore.__cuceicoreMockDb) saveSnapshot(globalStore.__cuceicoreMockDb);
}

/** Genera un id único con prefijo (p. ej. "tsk-12"), como lo haría una base con autoincremento. */
export function nextId(prefix: string): string {
  return `${prefix}-${getDb().nextId++}`;
}

/**
 * Guarda en memoria los archivos subidos en un formulario y devuelve sus
 * metadatos públicos para adjuntarlos a una tarea o a una entrega.
 */
export async function storeUploadedFiles(
  files: File[],
  owner: { ownerCode: string; classId: string; kind: StoredFile["kind"] },
): Promise<FileAttachment[]> {
  const db = getDb();
  const result: FileAttachment[] = [];
  for (const file of files) {
    const meta: FileAttachment = {
      id: nextId("file"),
      name: file.name,
      size: file.size,
      mimeType: file.type || "application/octet-stream",
    };
    db.files[meta.id] = { ...meta, ...owner, data: new Uint8Array(await file.arrayBuffer()) };
    result.push(meta);
  }
  return result;
}

/** Elimina de memoria el contenido de los archivos indicados (al anular una entrega o borrar una tarea). */
export function deleteStoredFiles(attachments: FileAttachment[]): void {
  const db = getDb();
  for (const a of attachments) delete db.files[a.id];
}
