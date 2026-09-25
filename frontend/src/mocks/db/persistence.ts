/**
 * Persistencia en disco de la base simulada.
 *
 * Si la variable de entorno `MOCK_DB_FILE` indica una ruta (en Docker:
 * `/app/data/mock-db.json`, dentro de un volumen), la base se guarda en ese
 * archivo JSON después de cada cambio y se vuelve a cargar al arrancar. Así
 * las clases, tareas, entregas, archivos, solicitudes y casos sobreviven a
 * reinicios y recreaciones del contenedor. Sin la variable, la base vive
 * solo en memoria.
 *
 * El contenido de los archivos subidos (`Uint8Array`) no es serializable en
 * JSON, por eso se guarda en base64.
 */
import "server-only";

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import type { MockDb, StoredFile } from "@/mocks/db";

/**
 * Versión del formato del archivo. Si cambia la estructura de `MockDb`, se
 * incrementa y los archivos anteriores se descartan (se vuelve a sembrar).
 */
export const SNAPSHOT_VERSION = 1;

/** Forma en disco: igual que `MockDb`, con el contenido de los archivos en base64. */
interface Snapshot extends Omit<MockDb, "files"> {
  version: number;
  files: Record<string, Omit<StoredFile, "data"> & { data: string }>;
}

/** Ruta del archivo de persistencia, o `null` si está desactivada. */
export function snapshotPath(): string | null {
  return process.env.MOCK_DB_FILE || null;
}

/**
 * Carga la base guardada. Devuelve `null` si la persistencia está
 * desactivada, si el archivo no existe, si es de otra versión o si está
 * dañado (en ese caso se avisa en el log y se vuelve a sembrar).
 */
export function loadSnapshot(): MockDb | null {
  const path = snapshotPath();
  if (!path || !existsSync(path)) return null;
  try {
    const snapshot = JSON.parse(readFileSync(path, "utf8")) as Snapshot;
    if (snapshot.version !== SNAPSHOT_VERSION) {
      console.warn(`[mock-db] ${path} tiene la versión ${snapshot.version}; se vuelve a sembrar.`);
      return null;
    }
    // Se separa `version` (solo del archivo) del resto de las colecciones.
    const { files, ...rest } = snapshot;
    delete (rest as Partial<Snapshot>).version;
    return {
      ...rest,
      files: Object.fromEntries(
        Object.entries(files).map(([id, f]) => [id, { ...f, data: new Uint8Array(Buffer.from(f.data, "base64")) }]),
      ),
    };
  } catch (error) {
    console.warn(`[mock-db] No se pudo leer ${path}; se vuelve a sembrar.`, error);
    return null;
  }
}

/**
 * Guarda la base en disco. Escribe primero un archivo temporal y luego lo
 * renombra: si el proceso se interrumpe a la mitad, el archivo anterior
 * queda intacto.
 */
export function saveSnapshot(db: MockDb): void {
  const path = snapshotPath();
  if (!path) return;
  const snapshot: Snapshot = {
    ...db,
    version: SNAPSHOT_VERSION,
    files: Object.fromEntries(
      Object.entries(db.files).map(([id, f]) => [id, { ...f, data: Buffer.from(f.data).toString("base64") }]),
    ),
  };
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.tmp`;
  writeFileSync(temp, JSON.stringify(snapshot));
  renameSync(temp, path);
}
