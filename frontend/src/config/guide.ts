/**
 * Contenido del tutorial de cada portal:
 *  - TOUR: pasos del recorrido guiado (se resalta una parte real de la pantalla).
 *  - HOW_TO: tareas comunes explicadas paso a paso en la página "Guía".
 *
 * Escrito para alguien que entra por primera vez: frases cortas, una idea por
 * paso y los nombres de botones tal como aparecen en pantalla.
 */
import type { Role } from "@/types/roles";

/** Un paso del recorrido guiado. */
export interface TourStep {
  /**
   * Valores de `data-tour` a resaltar, en orden de preferencia; se usa el
   * primero que esté visible (p. ej. el menú lateral en escritorio o el botón
   * "Menú" en móvil). Sin objetivo, el paso aparece al centro.
   */
  targets?: string[];
  title: string;
  body: string;
}

/** Pasos comunes a los tres portales (van después del paso de bienvenida). */
const COMMON_STEPS: TourStep[] = [
  {
    targets: ["menu", "menu-movil"],
    title: "El menú",
    body: "Aquí están todas las secciones. Cada opción tiene una frase que dice qué encontrarás.",
  },
  {
    targets: ["ayuda"],
    title: "Qué puedes hacer aquí",
    body: "Arriba de cada sección hay un recuadro con lo que puedes hacer en ella. Puedes ocultarlo cuando ya no lo necesites.",
  },
  {
    targets: ["avisos"],
    title: "Avisos y fechas",
    body: "Las fechas importantes de la UdeG: exámenes, vacaciones y cuándo abren los trámites. Lo que pasa hoy se marca en dorado.",
  },
  {
    targets: ["buscar"],
    title: "Buscar",
    body: "Si no encuentras algo, escríbelo aquí y te lleva a la sección. También funciona con Ctrl + K.",
  },
  {
    targets: ["tema"],
    title: "Tema de colores",
    body: "Cambia entre claro, oscuro o el modo para daltonismo. Se guarda para la próxima vez.",
  },
  {
    targets: ["usuario"],
    title: "Tu cuenta",
    body: "Tus datos, cerrar sesión y volver a ver este recorrido cuando quieras.",
  },
];

/**
 * Pasos comunes para los portales con diseño propio (alumno y administrativo):
 * no tienen recuadro de ayuda ni tablero de avisos (la ayuda vive en Guía) y
 * su menú es de una línea por sección, así que el texto del menú cambia.
 */
function portalSteps(menuBody: string): TourStep[] {
  return COMMON_STEPS.filter((s) => !s.targets?.some((t) => t === "ayuda" || t === "avisos")).map((s) =>
    s.targets?.includes("menu") ? { ...s, body: menuBody } : s,
  );
}

/** Recorrido completo de cada portal. */
export const TOUR: Record<Role, TourStep[]> = {
  alumno: [
    { title: "Bienvenido a CuceiCORE", body: "Te mostramos dónde está cada cosa. Son unos pasos cortos y puedes salir cuando quieras." },
    ...portalSteps("Aquí están todas las secciones. Junto a Pendientes ves cuántas actividades te faltan por entregar."),
    {
      targets: ["nav:/alumno/clases", "menu-movil"],
      title: "Tus clases",
      body: "En Mis clases ves los avisos de tus profesores, abres tus tareas y entregas tus trabajos.",
    },
    {
      title: "Listo",
      body: "Si algo no queda claro, abre Guía en el menú: ahí está paso a paso cómo entregar una tarea o pedir una constancia.",
    },
  ],
  profesor: [
    { title: "Bienvenido a CuceiCORE", body: "Te mostramos dónde está cada cosa. Son unos pasos cortos y puedes salir cuando quieras." },
    ...portalSteps("Aquí están todas las secciones. Junto a Tareas ves cuántas entregas esperan calificación."),
    {
      targets: ["nav:/profesor/tareas", "menu-movil"],
      title: "Tareas",
      body: "Aquí creas actividades (en línea o presenciales) y calificas lo que entregan tus alumnos.",
    },
    {
      title: "Listo",
      body: "En Guía, dentro del menú, está paso a paso cómo crear una actividad, calificar y ver la libreta.",
    },
  ],
  admin: [
    { title: "Bienvenido a CuceiCORE", body: "Te mostramos dónde está cada cosa. Son unos pasos cortos y puedes salir cuando quieras." },
    ...portalSteps("Aquí están todas las secciones y, abajo, los filtros de la bandeja. Junto a Solicitudes ves cuántas esperan que alguien las tome."),
    {
      targets: ["nav:/admin/solicitudes", "menu-movil"],
      title: "Solicitudes",
      body: "Aquí llegan los trámites de los alumnos. Los tomas, los revisas y los apruebas o rechazas.",
    },
    {
      title: "Listo",
      body: "En Guía, dentro del menú, está paso a paso cómo atender una solicitud y dar seguimiento a un caso.",
    },
  ],
};

/** Una tarea común explicada paso a paso. */
export interface HowTo {
  title: string;
  /** Sección donde empieza (enlace directo). */
  href: string;
  steps: string[];
}

export const HOW_TO: Record<Role, HowTo[]> = {
  alumno: [
    {
      title: "Entregar una tarea",
      href: "/alumno/clases",
      steps: [
        "Abre Mis clases y entra a la materia.",
        "En la pestaña Trabajo de clase, abre la tarea.",
        "Lee las instrucciones y descarga el material si hay.",
        "En el recuadro Tu trabajo, pulsa Agregar archivo y elige tu archivo.",
        "Pulsa Entregar. El estado cambia a Entregada.",
      ],
    },
    {
      title: "Pedir una constancia o tu kardex",
      href: "/alumno/tramites",
      steps: [
        "Abre Trámites.",
        "Elige los documentos que necesitas.",
        "Pulsa Solicitar documentos seleccionados.",
        "Revisa el estado en tu historial: Enviada, En revisión y Aprobada.",
        "Cuando esté aprobada, descarga tu documento desde el detalle.",
      ],
    },
    {
      title: "Saber qué tengo pendiente",
      href: "/alumno/pendientes",
      steps: [
        "Abre Pendientes.",
        "La pestaña Por entregar muestra lo que vence primero arriba.",
        "Las tareas en Vencidas ya pasaron su fecha: entrégalas lo antes posible si el profesor lo permite.",
      ],
    },
    {
      title: "Armar tu horario",
      href: "/alumno/registro",
      steps: [
        "Abre Armar horario.",
        "Busca la materia y pulsa Agregar en el grupo que prefieras.",
        "Revisa la vista previa de tu semana; los grupos que chocan se bloquean solos.",
        "Pulsa Registrar materias.",
      ],
    },
  ],
  profesor: [
    {
      title: "Crear una actividad",
      href: "/profesor/tareas",
      steps: [
        "Abre Tareas y pulsa Nueva actividad.",
        "Escribe el título, las instrucciones y la fecha de entrega.",
        "Elige si es en línea (los alumnos suben archivo) o presencial (solo registras la calificación).",
        "Indica la ponderación y el grupo o grupos.",
        "Pulsa Publicar.",
      ],
    },
    {
      title: "Calificar entregas",
      href: "/profesor/tareas",
      steps: [
        "Abre Tareas; la pestaña Por calificar muestra lo pendiente.",
        "Abre la actividad y elige a un alumno.",
        "Descarga su entrega, escribe la calificación y pulsa Guardar calificación.",
      ],
    },
    {
      title: "Publicar un aviso para tu grupo",
      href: "/profesor/clases",
      steps: ["Abre Mis clases y entra al grupo.", "En la pestaña Tablón, escribe el aviso.", "Pulsa Publicar; tus alumnos lo verán en su tablón."],
    },
    {
      title: "Ver los promedios de un grupo",
      href: "/profesor/calificaciones",
      steps: ["Abre Calificaciones.", "Elige el grupo.", "Revisa la libreta; puedes descargarla en CSV."],
    },
  ],
  admin: [
    {
      title: "Atender una solicitud",
      href: "/admin/solicitudes",
      steps: [
        "Abre Solicitudes; la pestaña Por atender muestra lo más antiguo primero.",
        "Pulsa Tomar para quedarte con la solicitud.",
        "Revisa los datos del alumno y del trámite.",
        "Pulsa Aprobar, o Rechazar y escribe el motivo.",
      ],
    },
    {
      title: "Validar un alta o baja de materia",
      href: "/admin/solicitudes",
      steps: [
        "Abre la solicitud de alta o baja.",
        "Revisa si hay cupo y si choca con el horario del alumno (se muestra en el detalle).",
        "Aprueba para que el cambio se aplique al grupo.",
      ],
    },
    {
      title: "Dar seguimiento a un alumno en riesgo",
      href: "/admin/problematicas",
      steps: [
        "Abre Problemáticas y revisa la detección temprana.",
        "Pulsa Abrir caso en el alumno.",
        "Registra notas de lo que se acordó.",
        "Cuando se resuelva, marca el caso como resuelto.",
      ],
    },
  ],
};
