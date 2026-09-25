/**
 * Solicitudes de trámites iniciales.
 *
 * Cubren todos los estados para que el historial del alumno no aparezca vacío:
 * aprobada (con documento descargable), rechazada, en revisión y enviada.
 * Las fechas son relativas al arranque del servidor, igual que en el LMS.
 */
import type { StudentRequest } from "@/types/requests";

const DAY_MS = 24 * 60 * 60 * 1000;
const CONTROL_ESCOLAR = "Control Escolar";

/** Construye las solicitudes iniciales con fechas relativas a `now`. */
export function buildRequestsSeed(now: Date): StudentRequest[] {
  /** Fecha ISO a `days` días de `now` (negativos = pasado), a la hora indicada. */
  const at = (days: number, hour: number) => {
    const d = new Date(now.getTime() + days * DAY_MS);
    d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };

  return [
    {
      id: "TR-2026-00007",
      studentCode: "219345678",
      details: { type: "constancia", kind: "estudios", purpose: "Trámite de beca", copies: 1, format: "digital" },
      status: "aprobada",
      createdAt: at(-20, 10),
      history: [
        { status: "enviada", at: at(-20, 10), by: "Ana Sofía Ramírez Torres" },
        { status: "en-revision", at: at(-19, 9), by: CONTROL_ESCOLAR },
        { status: "aprobada", at: at(-18, 12), by: CONTROL_ESCOLAR, note: "Documento disponible para descarga." },
      ],
    },
    {
      id: "TR-2026-00011",
      studentCode: "219345678",
      details: { type: "constancia", kind: "calificaciones", purpose: "Solicitud de empleo", copies: 2, format: "impreso" },
      status: "rechazada",
      createdAt: at(-10, 16),
      history: [
        { status: "enviada", at: at(-10, 16), by: "Ana Sofía Ramírez Torres" },
        { status: "en-revision", at: at(-9, 10), by: CONTROL_ESCOLAR },
        {
          status: "rechazada",
          at: at(-8, 13),
          by: CONTROL_ESCOLAR,
          note: "Tienes un adeudo pendiente en la Biblioteca. Regulariza tu situación y vuelve a solicitar.",
        },
      ],
    },
    {
      id: "TR-2026-00015",
      studentCode: "219345678",
      details: { type: "kardex-certificado", purpose: "Solicitud de movilidad estudiantil", copies: 1, format: "impreso" },
      status: "en-revision",
      createdAt: at(-3, 11),
      history: [
        { status: "enviada", at: at(-3, 11), by: "Ana Sofía Ramírez Torres" },
        { status: "en-revision", at: at(-2, 9), by: CONTROL_ESCOLAR },
      ],
    },
    {
      id: "TR-2026-00018",
      studentCode: "220456789",
      details: { type: "constancia", kind: "horario", purpose: "Descuento en transporte público", copies: 1, format: "digital" },
      status: "enviada",
      createdAt: at(-1, 17),
      history: [{ status: "enviada", at: at(-1, 17), by: "Diego Hernández Castillo" }],
    },
  ];
}

/** Número consecutivo del siguiente folio (el último folio sembrado es el 18). */
export const NEXT_REQUEST_NUMBER = 19;
