/**
 * Base de datos simulada en memoria del servidor.
 *
 * Guarda los datos que cambian durante el uso de la aplicación (clases,
 * tareas, entregas, avisos y solicitudes). Vive en la memoria del proceso de
 * Node, así que:
 *  - Es COMPARTIDA entre todos los navegadores y usuarios: lo que un alumno
 *    entrega o solicita lo verán el profesor o el administrativo.
 *  - Se REINICIA a los datos semilla cuando el servidor o el contenedor se
 *    reinicia.
 *
 * Se guarda en `globalThis` porque, en modo desarrollo, Next.js recarga los
 * módulos con cada cambio de código; `globalThis` sobrevive a esas recargas y
 * evita perder los cambios en cada edición.
 */
import "server-only";

import { CLASS_GROUPS } from "@/mocks/data/classes";
import { buildLmsSeed } from "@/mocks/data/lms";
import { buildRequestsSeed, NEXT_REQUEST_NUMBER } from "@/mocks/data/requests";
import type { ClassGroup } from "@/types/academic";
import type { Announcement, Submission, Task } from "@/types/lms";
import type { StudentRequest } from "@/types/requests";

/** Colecciones mutables de la base de datos simulada. */
export interface MockDb {
  classes: ClassGroup[];
  tasks: Task[];
  submissions: Submission[];
  announcements: Announcement[];
  requests: StudentRequest[];
  /** Consecutivo para generar el siguiente folio de solicitud. */
  nextRequestNumber: number;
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
    nextRequestNumber: NEXT_REQUEST_NUMBER,
    seededAt: now.toISOString(),
  };
}

// Tipado de la propiedad que se agrega a `globalThis`.
const globalStore = globalThis as typeof globalThis & { __cuceicoreMockDb?: MockDb };

/** Devuelve la instancia única de la base; la crea en el primer acceso. */
export function getDb(): MockDb {
  globalStore.__cuceicoreMockDb ??= createDb();
  return globalStore.__cuceicoreMockDb;
}
