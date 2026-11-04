"use server";

/**
 * Server Actions del portal del alumno: entregas de tareas, trámites, perfil y tutor.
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
import { CREDENTIAL_FILES, DOCUMENT_TYPES, INQUIRY_OPTIONS, INQUIRY_TYPES, MAX_CREDENTIAL_BYTES } from "@/config/request-types";
import { apiRequest, toActionState } from "@/lib/api/client";
import { requireRole } from "@/lib/auth/dal";
import type { DocumentType, InquiryType, StudentRequest } from "@/types/requests";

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

/** Campos de un documento (constancia, copia certificada o kardex). */
const documentFields = {
  purpose: z.string().trim().min(3, "Indica para qué necesitas el documento.").max(120),
  format: z.enum(["digital", "impreso"], { error: "Elige un formato de entrega." }),
};

/** Cantidad de copias de un documento. */
const copiesField = z.coerce.number().int().min(1, "Mínimo 1 copia.").max(3, "Máximo 3 copias.");

/** Campos comunes de alta y baja de materia. */
const enrollmentFields = {
  groupId: z.string().min(1, "Elige un grupo."),
  reason: z.string().trim().min(10, "Explica el motivo (mínimo 10 caracteres).").max(500),
};

/**
 * Esquema del formulario de trámites. `z.discriminatedUnion` elige las reglas
 * según el campo `type`, igual que el tipo `RequestDetails`. Las opciones
 * válidas de cada aclaración se revisan con `INQUIRY_OPTIONS`.
 */
const RequestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.enum(DOCUMENT_TYPES as [DocumentType, ...DocumentType[]]), copies: copiesField, ...documentFields }),
  z.object({
    type: z.enum(INQUIRY_TYPES as [InquiryType, ...InquiryType[]]),
    option: z.string().min(1, "Elige una opción."),
    message: z.string().trim().min(10, "Explica tu caso (mínimo 10 caracteres).").max(1000),
  }),
  z.object({
    type: z.enum(["articulo-33", "articulo-34", "articulo-35"]),
    message: z.string().trim().min(30, "Tu escrito debe explicar tu caso (mínimo 30 caracteres).").max(2000),
  }),
  z.object({ type: z.literal("alta-materia"), courseKey: z.string().min(1, "Elige una materia."), ...enrollmentFields }),
  z.object({ type: z.literal("baja-materia"), ...enrollmentFields }),
]);

/**
 * Crea una solicitud (una aclaración, un alta o una baja) y redirige a su
 * detalle. La API aplica las reglas: alta con cupo y sin traslape, baja de un
 * grupo inscrito y sin solicitudes activas duplicadas.
 *
 * @backend student.createRequest
 */
export async function createRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("alumno");
  const parsed = RequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Revisa los campos marcados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  if ("option" in parsed.data && !(parsed.data.option in INQUIRY_OPTIONS[parsed.data.type])) {
    return { error: "Revisa los campos marcados.", fieldErrors: { option: ["Elige una opción de la lista."] } };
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
 * Pide varios documentos a la vez (el "carrito" de SIATCE): por cada
 * documento marcado llega `doc=<tipo>` y su cantidad en `copies-<tipo>`. La
 * API crea una solicitud por documento y aquí se regresa al menú de trámites
 * con los folios creados.
 *
 * @backend student.createDocuments
 */
export async function createDocuments(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("alumno");
  const types = formData.getAll("doc").map(String);
  const parsed = z
    .object({
      items: z
        .array(z.object({ type: z.enum(DOCUMENT_TYPES as [DocumentType, ...DocumentType[]]), copies: copiesField }))
        .min(1, "Marca al menos un documento."),
      ...documentFields,
    })
    .safeParse({
      items: types.map((type) => ({ type, copies: formData.get(`copies-${type}`) ?? 1 })),
      purpose: formData.get("purpose") ?? "",
      format: formData.get("format") ?? "",
    });
  if (!parsed.success) {
    return { error: "Revisa los campos marcados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }

  let created: StudentRequest[];
  try {
    created = await apiRequest<StudentRequest[]>("student.createDocuments", { body: parsed.data });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  redirect(`/alumno/tramites?enviadas=${created.map((r) => r.id).join(",")}`);
}

/**
 * Solicitud de credencial con foto, firma e identificación (un archivo cada
 * una). Se revisan formato y tamaño antes de subirlos; la API lo repite.
 *
 * @backend student.createCredential
 */
export async function createCredential(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("alumno");
  const body = new FormData();
  const fieldErrors: Record<string, string[]> = {};
  for (const [field, { label, accept }] of Object.entries(CREDENTIAL_FILES)) {
    const file = formData.get(field);
    if (!(file instanceof File) || file.size === 0) fieldErrors[field] = [`Adjunta tu ${label.toLowerCase()}.`];
    else if (!accept.includes(file.type)) fieldErrors[field] = ["Formato no permitido."];
    else if (file.size > MAX_CREDENTIAL_BYTES) fieldErrors[field] = ["El archivo no puede superar 2 MB."];
    else body.set(field, file, file.name);
  }
  if (Object.keys(fieldErrors).length > 0) return { error: "Revisa los campos marcados.", fieldErrors };

  let created: StudentRequest;
  try {
    created = await apiRequest<StudentRequest>("student.createCredential", { formData: body });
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

// ============================================================ Perfil

/**
 * Actualiza correo alterno y teléfonos (vacío = se borra el dato). La API
 * valida el formato y normaliza los teléfonos a 10 dígitos.
 *
 * @backend auth.updateContact
 */
export async function updateContact(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("alumno");
  const body = {
    altEmail: String(formData.get("altEmail") ?? "").trim(),
    homePhone: String(formData.get("homePhone") ?? "").trim(),
    mobilePhone: String(formData.get("mobilePhone") ?? "").trim(),
  };
  try {
    await apiRequest("auth.updateContact", { body });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePath("/alumno/perfil");
  return { ok: true, message: "Datos de contacto actualizados." };
}

/**
 * Cambia la contraseña. La confirmación se revisa aquí; la API exige la
 * contraseña actual y cierra las sesiones abiertas en otros equipos.
 *
 * @backend auth.changePassword
 */
export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("alumno");
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  if (newPassword !== String(formData.get("confirmPassword") ?? "")) {
    return { error: "Revisa los campos marcados.", fieldErrors: { confirmPassword: ["Las contraseñas no coinciden."] } };
  }
  try {
    await apiRequest("auth.changePassword", { body: { currentPassword, newPassword } });
  } catch (error) {
    return toActionState(error);
  }
  return { ok: true, message: "Contraseña actualizada. Cerramos tus sesiones en otros equipos." };
}

// ============================================================ Tutor

/**
 * Envía un mensaje al tutor: la API lo registra como caso de tutorías que
 * atiende el personal (y su tutor, si también es administrativo).
 *
 * @backend student.sendTutorMessage
 */
export async function sendTutorMessage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireRole("alumno");
  const parsed = z
    .object({
      topic: z.string().min(1, "Elige un tema."),
      title: z.string().trim().min(5, "Escribe un asunto (mínimo 5 caracteres).").max(120),
      description: z.string().trim().min(10, "Escribe tu mensaje (mínimo 10 caracteres).").max(2000),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: "Revisa los campos marcados.", fieldErrors: z.flattenError(parsed.error).fieldErrors };
  }
  try {
    await apiRequest("student.sendTutorMessage", { body: parsed.data });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Mensaje enviado a tu tutor." };
}

// ============================================================ Registro de materias

/**
 * Agenda los grupos elegidos en "Armar horario" (todo o nada). La API
 * revisa el periodo, el turno, los lugares liberados, un grupo por materia y
 * que no choquen con el horario.
 *
 * @backend student.register
 */
export async function registerGroups(groupIds: string[]): Promise<ActionState> {
  await requireRole("alumno");
  const ids = [...new Set(groupIds.filter((id) => /^\d{6}$/.test(id)))];
  if (ids.length === 0) return { error: "Elige al menos un grupo." };
  try {
    await apiRequest("student.register", { body: { groupIds: ids } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: ids.length === 1 ? "Materia agendada." : `${ids.length} materias agendadas.` };
}

/**
 * Suelta un grupo agendado mientras el periodo siga abierto (libera el lugar).
 *
 * @backend student.unregister
 */
export async function unregisterGroup(groupId: string): Promise<ActionState> {
  await requireRole("alumno");
  try {
    await apiRequest("student.unregister", { params: { groupId } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Soltaste el grupo; su lugar quedó libre." };
}

/**
 * Acepta la invitación a un aula recién abierta: la clase aparece en Mis clases.
 *
 * @backend student.acceptInvitation
 */
export async function acceptInvitation(groupId: string): Promise<ActionState> {
  await requireRole("alumno");
  try {
    await apiRequest("student.acceptInvitation", { params: { groupId } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: "Te uniste a la clase." };
}

// ============================================================ Colegiatura

/**
 * Paga la colegiatura del calendario en curso (simulado: no hay datos de tarjeta).
 * La API evita pagar dos veces; transferencia y banco quedan por conciliar.
 *
 * @backend student.payTuition
 */
export async function payTuition(method: "tarjeta" | "transferencia" | "banco"): Promise<ActionState> {
  await requireRole("alumno");
  try {
    await apiRequest("student.payTuition", { body: { method } });
  } catch (error) {
    return toActionState(error);
  }
  revalidatePortals();
  return { ok: true, message: method === "tarjeta" ? "Pago registrado." : "Reportaste tu pago; Control Escolar lo conciliará." };
}
