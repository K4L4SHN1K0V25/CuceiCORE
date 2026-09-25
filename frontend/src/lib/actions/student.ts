"use server";

/**
 * Server Actions del portal del alumno: entregas de tareas y trámites.
 *
 * Cada acción:
 *  1. Verifica la sesión y el rol con `requireRole("alumno")` (no se confía
 *     solo en el proxy, como recomienda la guía de seguridad de Next.js).
 *  2. Valida los datos recibidos y las reglas de negocio.
 *  3. Modifica la base simulada en memoria (`getDb()`).
 *  4. Llama a `revalidatePath` para que las páginas del portal muestren los
 *     datos actualizados.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as z from "zod";

import { MAX_SUBMISSION_BYTES, MAX_SUBMISSION_FILES } from "@/config/lms";
import { requireRole } from "@/lib/auth/dal";
import { deleteStoredFiles, getDb, saveDb, storeUploadedFiles } from "@/mocks/db";
import { getAltaOptions, getBajaOptions, getStudentTask } from "@/services/student";
import type { RequestDetails, StudentRequest } from "@/types/requests";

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
 * Confirma un cambio: guarda la base simulada (persistencia en Docker) y
 * refresca las páginas del portal del alumno y del profesor (el profesor ve
 * las entregas en su bandeja de revisión).
 */
function saveAndRevalidate() {
  saveDb();
  revalidatePath("/alumno", "layout");
  revalidatePath("/profesor", "layout");
}

// ============================================================ Entregas de tareas

/**
 * Entrega una tarea en línea.
 * Campos: `classId`, `taskId`, `comment` (opcional) y `files` (uno o varios archivos).
 * El contenido de los archivos se guarda en la memoria de la base simulada
 * para que el profesor pueda descargarlos al calificar; la entrega solo
 * guarda sus metadatos (nombre, tamaño y tipo).
 *
 * @backend student.submit
 */
export async function submitTask(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("alumno");
  const classId = String(formData.get("classId") ?? "");
  const taskId = String(formData.get("taskId") ?? "");
  const comment = String(formData.get("comment") ?? "").trim();
  // `getAll` devuelve todos los valores del campo; se descartan entradas vacías
  // (el navegador envía un archivo vacío sin nombre si no se eligió ninguno).
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);

  // Reglas de negocio: la tarea debe ser del alumno, en línea y no calificada.
  const view = getStudentTask(user.code, classId, taskId);
  if (!view) return { error: "La tarea no existe o no pertenece a tus clases." };
  if (view.task.mode !== "online") return { error: "Esta actividad es presencial y no requiere entrega." };
  if (view.submission?.grade !== undefined) return { error: "La tarea ya fue calificada." };
  if (view.submission?.submittedAt) return { error: "Ya entregaste esta tarea. Anula la entrega para modificarla." };

  // Validación de archivos.
  if (files.length === 0) return { fieldErrors: { files: ["Adjunta al menos un archivo."] } };
  if (files.length > MAX_SUBMISSION_FILES) {
    return { fieldErrors: { files: [`Puedes adjuntar como máximo ${MAX_SUBMISSION_FILES} archivos.`] } };
  }
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  if (totalBytes > MAX_SUBMISSION_BYTES) {
    return { fieldErrors: { files: ["El tamaño total de los archivos no puede superar 5 MB."] } };
  }

  const attachments = await storeUploadedFiles(files, { ownerCode: user.code, classId, kind: "entrega" });

  // Se sustituye cualquier registro previo del alumno para esta tarea.
  const db = getDb();
  db.submissions = db.submissions.filter((s) => !(s.taskId === taskId && s.studentCode === user.code));
  db.submissions.push({
    taskId,
    studentCode: user.code,
    files: attachments,
    comment: comment || undefined,
    submittedAt: new Date().toISOString(),
  });

  saveAndRevalidate();
  return { ok: true };
}

/**
 * Anula una entrega (como "Anular entrega" en Classroom) para poder
 * corregirla. No se permite si la tarea ya fue calificada.
 *
 * @backend student.unsubmit
 */
export async function unsubmitTask(classId: string, taskId: string): Promise<ActionState> {
  const user = await requireRole("alumno");
  const view = getStudentTask(user.code, classId, taskId);
  if (!view?.submission?.submittedAt) return { error: "No hay una entrega que anular." };
  if (view.submission.grade !== undefined) return { error: "No puedes anular una entrega ya calificada." };

  const db = getDb();
  // También se libera el contenido de los archivos que se habían subido.
  deleteStoredFiles(view.submission.files);
  db.submissions = db.submissions.filter((s) => !(s.taskId === taskId && s.studentCode === user.code));
  saveAndRevalidate();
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
 * Crea una solicitud de trámite y redirige a su detalle.
 * Además del formato, valida reglas de negocio:
 *  - Alta: la materia debe estar disponible, el grupo debe tener cupo y no
 *    chocar con el horario actual.
 *  - Baja: el grupo debe ser uno en el que el alumno está inscrito.
 *  - No se permite duplicar una solicitud activa de alta/baja del mismo grupo.
 *
 * @backend student.createRequest
 */
export async function createRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("alumno");
  const parsed = RequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Revisa los campos marcados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  const data = parsed.data;
  let details: RequestDetails;

  switch (data.type) {
    case "constancia":
    case "kardex-certificado":
      details = data;
      break;
    case "alta-materia": {
      const option = getAltaOptions(user.code).find((o) => o.course.key === data.courseKey);
      const group = option?.groups.find((g) => g.id === data.groupId);
      if (!option || !group) return { error: "La materia o el grupo elegido no está disponible para ti." };
      if (group.seats === 0) return { fieldErrors: { groupId: ["El grupo no tiene cupo."] } };
      if (group.conflict) return { fieldErrors: { groupId: ["El grupo se traslapa con tu horario actual."] } };
      details = data;
      break;
    }
    case "baja-materia": {
      const option = getBajaOptions(user.code).find((o) => o.group.id === data.groupId);
      if (!option) return { fieldErrors: { groupId: ["No estás inscrito en ese grupo."] } };
      details = { ...data, courseKey: option.course.key };
      break;
    }
  }

  const db = getDb();

  // Evita solicitudes activas duplicadas para el mismo grupo.
  if (details.type === "alta-materia" || details.type === "baja-materia") {
    const groupId = details.groupId;
    const duplicate = db.requests.some(
      (r) =>
        r.studentCode === user.code &&
        r.details.type === details.type &&
        "groupId" in r.details &&
        r.details.groupId === groupId &&
        (r.status === "enviada" || r.status === "en-revision"),
    );
    if (duplicate) return { error: "Ya tienes una solicitud activa para ese grupo." };
  }

  const now = new Date().toISOString();
  // Folio con año y consecutivo de 5 dígitos: TR-2026-00019.
  const id = `TR-${new Date().getFullYear()}-${String(db.nextRequestNumber++).padStart(5, "0")}`;
  const request: StudentRequest = {
    id,
    studentCode: user.code,
    details,
    status: "enviada",
    createdAt: now,
    history: [{ status: "enviada", at: now, by: user.name }],
  };
  db.requests.push(request);

  saveAndRevalidate();
  redirect(`/alumno/tramites/${id}`);
}

/**
 * Cancela una solicitud propia que aún no ha sido tomada por Control Escolar.
 *
 * @backend student.cancelRequest
 */
export async function cancelRequest(id: string): Promise<ActionState> {
  const user = await requireRole("alumno");
  const request = getDb().requests.find((r) => r.id === id && r.studentCode === user.code);
  if (!request) return { error: "La solicitud no existe." };
  if (request.status !== "enviada") return { error: "Solo puedes cancelar solicitudes que aún no están en revisión." };

  request.status = "cancelada";
  request.history.push({ status: "cancelada", at: new Date().toISOString(), by: user.name });
  saveAndRevalidate();
  return { ok: true };
}
