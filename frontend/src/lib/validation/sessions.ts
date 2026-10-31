/**
 * Validación con Zod del horario semanal de un grupo. La usan el
 * administrativo (crear y editar grupos) y el profesor (proponer otro
 * horario). La API vuelve a validar lo mismo y además los choques.
 */
import * as z from "zod";

import { toMinutes } from "@/lib/academic";

/** Hora "HH:MM" de 24 h. */
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida.");

/** Una sesión semanal del grupo, tal como la envía el editor de horario. */
export const sessionSchema = z
  .object({
    day: z.coerce.number().int().min(1).max(6),
    start: timeSchema,
    end: timeSchema,
    room: z.string().trim().min(3, "Indica el aula.").max(60),
  })
  .refine((s) => toMinutes(s.start) < toMinutes(s.end), { message: "La hora de inicio debe ser anterior a la de término." })
  .refine((s) => toMinutes(s.start) >= toMinutes("07:00") && toMinutes(s.end) <= toMinutes("21:00"), {
    message: "Las clases deben estar entre 07:00 y 21:00.",
  });

/** De 1 a 4 sesiones por semana. */
export const sessionsSchema = z.array(sessionSchema).min(1, "Agrega al menos una sesión.").max(4, "Máximo 4 sesiones por semana.");

/** El editor de horario envía las sesiones serializadas en JSON en un campo del formulario. */
export const sessionsJsonSchema = z
  .string()
  .transform((text, ctx) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      ctx.addIssue({ code: "custom", message: "Horario inválido." });
      return z.NEVER;
    }
  })
  .pipe(sessionsSchema);
