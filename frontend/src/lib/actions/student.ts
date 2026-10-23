"use server";

/**
 * Server Actions del portal del alumno: entregas de tareas y trámites.
 *
 * Cada acción:
 *  1. Verifica la sesión y el rol con `requireRole("alumno")` (no se confía
 *     solo en el proxy, como recomienda la guía de seguridad de Next.js).
 *  2. Valida el formato con Zod (respuesta inmediata en el formulario).
 *  3. Llama a la API, que aplica las reglas de negocio y guarda el cambio;
 *     sus errores se convierten en `ActionState` con `toActionState`.
 *  4. Llama a `revalidatePath` para que los portales muestren los datos nuevos.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";

import { MAX_SUBMISSION_BYTES, MAX_SUBMISSION_FILES } from "@/config/lms";
import { apiRequest, toActionState } from "@/lib/api/client";
import { requireRole } from "@/lib/auth/dal";
import type { StudentRequest } from "@/types/requests";

/** Estado genérico que devuelven las acciones a sus formularios. */
export interface ActionState {
  /** `true` cuando la operación se completó. */
  ok?: boolean;
  /** Mensaje de error general. */
  error?: string;
  /** Mensaje de éxito para mostrar en un toast. */
  message?: string;
  /** Errores por campo. */
  fieldErrors?: Record<string, string[] | undefined>;
}

/**
 * Refresca las páginas del portal del alumno y del profesor (el profesor ve
 * las entregas en su bandeja de revisión; el administrativo, los trámites).
 */
function revalidatePortals() {
  revalidatePath("/alumno", "layout");
  revalidatePath("/profesor", "layout");
  revalidatePath("/admin", "layout");
}

// ============================================================ Entregas de tareas

/**
 * Entrega una tarea en línea.
 * Campos: `classId`, `taskId`, `comment` (opcional) y `files` (uno o varios archivos).
 * La API revisa que la tarea sea del alumno, en línea, sin calificar y sin
 * entrega previa, y guarda los archivos.
 *
 * @backend student.submit
 */
export async function submitTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("alumno");
  const classId = String(formData.get("classId") ?? "");
  const taskId = String(formData.get("taskId") ?? "");
  // `getAll` devuelve todos los valores del campo; se descartan entradas vacías
  // (el navegador envía un archivo vacío sin nombre si no se eligió ninguno).
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);

  // Validación previa de archivos (la API la repite).
  if (files.length === 0) return { fieldErrors: { files: ["Adjunta al menos un archivo."] } };
  if (files.length > MAX_SUBMISSION_FILES) {
    return { fieldErrors: { files: [`Puedes adjuntar como máximo ${MAX_SUBMISSION_FILES} archivos.`] } };
  }
  if (files.reduce((sum, f) => sum + f.size, 0) > MAX_SUBMISSION_BYTES) {
    return { fieldErrors: { files: ["El tamaño total de los archivos no puede superar 5 MB."] } };
  }

  const body = new FormData();
  body.set("comment", String(formData.get("comment") ?? "").trim());
  for (const file of files) body.append("files", file, file.name);
  try {
    await apiRequest("student.submit", { params: { classId, taskId }, formData: body });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true };
}

/**
 * Anula una entrega (como "Anular entrega" en Classroom) para poder
 * corregirla. La API la rechaza si la tarea ya fue calificada.
 *
 * @backend student.unsubmit
 */
export async function unsubmitTask(classId: string, taskId: string): Promise<ActionState> {
  await requireRole("alumno");
  try {
    await apiRequest("student.unsubmit", { params: { classId, taskId } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true };
}

// ============================================================ Trámites

/** Campos comunes de constancias y kardex certificado. */
const documentFields = {
  purpose: z.string().trim().min(3, "Indica para qué necesitas el documento.").max(120),
  copies: z.coerce.number().int().min(1, "Mínimo 1 copia.").max(3, "Máximo 3 copias."),
  format: z.enum(["digital", "impreso"], { error: "Elige un formato de entrega." }),
};

/** Campos comunes de alta y baja de materia. */
const enrollmentFields = {
  groupId: z.string().min(1, "Elige un grupo."),
  reason: z.string().trim().min(10, "Explica el motivo (mínimo 10 caracteres).").max(500),
};

/**
 * Esquema del formulario de trámites. `z.discriminatedUnion` elige las reglas
 * según el campo `type`, igual que el tipo `RequestDetails`.
 */
const RequestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("constancia"), kind: z.enum(["estudios", "calificaciones", "horario"]), ...documentFields }),
  z.object({ type: z.literal("kardex-certificado"), ...documentFields }),
  z.object({ type: z.literal("alta-materia"), courseKey: z.string().min(1, "Elige una materia."), ...enrollmentFields }),
  z.object({ type: z.literal("baja-materia"), ...enrollmentFields }),
]);

/**
 * Crea una solicitud de trámite y redirige a su detalle. La API aplica las
 * reglas: alta con cupo y sin traslape, baja de un grupo inscrito y sin
 * solicitudes activas duplicadas.
 *
 * @backend student.createRequest
 */
export async function createRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("alumno");
  const parsed = RequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Revisa los campos marcados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  let created: StudentRequest;
  try {
    created = await apiRequest<StudentRequest>("student.createRequest", { body: parsed.data });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  redirect(`/alumno/tramites/${created.id}`);
}

/**
 * Cancela una solicitud propia que aún no ha sido tomada por Control Escolar.
 *
 * @backend student.cancelRequest
 */
export async function cancelRequest(id: string): Promise<ActionState> {
  await requireRole("alumno");
  try {
    await apiRequest("student.cancelRequest", { params: { requestId: id } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true };
}
