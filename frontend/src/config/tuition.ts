/**
 * Textos de la colegiatura y de la situación escolar: etiquetas, tonos y la
 * explicación de cada artículo del Reglamento General de Evaluación y
 * Promoción de Alumnos de la UdeG en lenguaje sencillo.
 */
import type { ChipTone } from "@/components/portal/ui/primitives";
import { formatDate } from "@/lib/format";
import type { ArticleType } from "@/types/requests";
import type { PaymentMethod, StudentStatus, TuitionOrder } from "@/types/tuition";

/** Etiqueta y tono del estado de una orden; "vencida" se deriva de la fecha. */
export function tuitionStatus(order: Pick<TuitionOrder, "status" | "overdue">): { label: string; tone: ChipTone } {
  if (order.overdue) return { label: "Vencida", tone: "red" };
  return {
    pendiente: { label: "Por pagar", tone: "amber" as const },
    "por-conciliar": { label: "Por conciliar", tone: "blue" as const },
    pagada: { label: "Pagada", tone: "green" as const },
    condonada: { label: "Condonada", tone: "violet" as const },
  }[order.status];
}

/** Formas de pago: nombre y qué pasa al elegirla. */
export const PAYMENT_METHODS: Record<PaymentMethod, { label: string; hint: string }> = {
  tarjeta: { label: "Tarjeta", hint: "Simulado: se acredita al momento, sin capturar datos de tarjeta." },
  transferencia: { label: "Transferencia", hint: "Con tu referencia. Control Escolar concilia el pago." },
  banco: { label: "Depósito en banco", hint: "Con tu orden impresa. Control Escolar concilia el pago." },
  ventanilla: { label: "Ventanilla de Control Escolar", hint: "Lo registra el personal de Control Escolar." },
};

/**
 * Fecha "AAAA-MM-DD" para mostrar. Se fija a mediodía en Guadalajara: a
 * medianoche UTC la fecha se vería un día antes.
 */
export function formatDueDate(day: string): string {
  return formatDate(`${day}T12:00:00-06:00`);
}

/** Tono de cada situación escolar. */
export const STANDING_TONE: Record<StudentStatus, ChipTone> = {
  Activo: "green",
  "Baja temporal": "neutral",
  Egresado: "blue",
  "Artículo 33": "amber",
  "Artículo 34": "amber",
  "Baja artículo 33": "red",
  "Baja artículo 35": "red",
  "Baja administrativa": "red",
};

/** Etapas en orden, para mostrar en qué punto del proceso está el alumno. */
export const STANDING_STAGES: { status: StudentStatus; caption: string }[] = [
  { status: "Activo", caption: "Sin adeudos de este proceso" },
  { status: "Artículo 33", caption: "Repites la materia" },
  { status: "Baja artículo 33", caption: "No la acreditaste" },
  { status: "Artículo 34", caption: "Última oportunidad" },
  { status: "Baja artículo 35", caption: "Baja definitiva" },
];

/** Qué es cada artículo: cuándo aplica y qué pasa si se aprueba. */
export const ARTICLE_INFO: Record<ArticleType, { when: string; result: string; placeholder: string }> = {
  "articulo-33": {
    when: "Reprobaste una materia también en periodo extraordinario.",
    result: "Repites la materia el siguiente ciclo en que se ofrezca y puedes acreditarla en ordinario o extraordinario. Si no la acreditas, causas baja.",
    placeholder: "Explica por qué reprobaste y cómo vas a acreditar la materia al repetirla.",
  },
  "articulo-34": {
    when: "Causaste baja por artículo 33. Solicítala antes de que inicie el siguiente ciclo.",
    result: "Tienes una última oportunidad solo en periodo ordinario, sin extraordinario. Si no acreditas todas las materias que adeudas, la baja es definitiva.",
    placeholder: "Expón tus argumentos: qué pasó, qué cambió y tu plan para acreditar. La Comisión también revisa tu historia académica y tu conducta.",
  },
  "articulo-35": {
    when: "Tu baja es definitiva. El artículo 35 no autoriza el reingreso a la misma carrera; solo cabe una excepción del Consejo de Centro.",
    result: "Si se autoriza por excepción, te reincorporas con la oportunidad del artículo 34 para el siguiente ciclo. No hay garantía de que se conceda.",
    placeholder: "Expón las circunstancias excepcionales de tu caso y por qué deberías poder reincorporarte.",
  },
};
