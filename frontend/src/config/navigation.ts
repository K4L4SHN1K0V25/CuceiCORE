/**
 * Definición del menú lateral (sidebar) para cada rol.
 *
 * El layout compartido (`AppShell`) lee esta configuración para pintar la
 * navegación, de modo que agregar un módulo nuevo solo requiere añadir una
 * entrada aquí. Si una ruta del menú no tiene una página creada en
 * `src/app`, Next.js muestra la página 404 (`src/app/not-found.tsx`).
 *
 * Cada entrada lleva además una descripción corta (se ve bajo el título) y la
 * ayuda "Qué puedes hacer aquí" de su página: escritas en lenguaje sencillo,
 * con verbos de acción, para quien no conoce el sistema.
 */
import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  CalendarDays,
  CalendarCheck,
  CalendarClock,
  CalendarPlus,
  ClipboardCheck,
  FileText,
  GraduationCap,
  LifeBuoy,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  Mail,
  MapPinned,
  Network,
  Newspaper,
  Scale,
  ShieldAlert,
  UserRoundCog,
  Users,
  UsersRound,
  Wallet,
} from "lucide-react";

import type { Role } from "@/types/roles";

/** Un elemento del menú lateral. */
export interface NavItem {
  /** Texto visible del enlace. */
  title: string;
  /** Ruta absoluta a la que navega. */
  href: string;
  /** Ícono de Lucide que acompaña al texto. */
  icon: LucideIcon;
  /** Frase corta bajo el título en el menú: qué hay en esa sección. */
  description: string;
  /** "Qué puedes hacer aquí": 2-4 acciones, en el recuadro de ayuda de la página. */
  help: string[];
}

/** Grupo de enlaces con un encabezado opcional (p. ej. "Aula virtual"). */
export interface NavSection {
  label?: string;
  items: NavItem[];
}

/**
 * Cookie con la preferencia del sidebar de escritorio ("1" = colapsado).
 * Vive aquí (módulo sin "use client") porque la leen tanto el servidor
 * (AppShell) como el cliente (DesktopSidebar).
 */
export const SIDEBAR_COOKIE = "sidebar_collapsed";

/**
 * Destinos de la barra inferior en móvil (máximo 5, por ancho). `href` es una
 * ruta del menú de abajo (de ahí se toma el ícono); `label` es una versión
 * corta del título que cabe en ~78px. El resto queda en el menú hamburguesa.
 */
export const MOBILE_TABS: Record<Role, { href: string; label: string }[]> = {
  alumno: [
    { href: "/alumno", label: "Inicio" },
    { href: "/alumno/clases", label: "Clases" },
    { href: "/alumno/pendientes", label: "Pendientes" },
    { href: "/alumno/horario", label: "Horario" },
    { href: "/alumno/tramites", label: "Trámites" },
  ],
  profesor: [
    { href: "/profesor", label: "Inicio" },
    { href: "/profesor/clases", label: "Clases" },
    { href: "/profesor/tareas", label: "Tareas" },
    { href: "/profesor/calificaciones", label: "Notas" },
    { href: "/profesor/horario", label: "Horario" },
  ],
  admin: [
    { href: "/admin", label: "Inicio" },
    { href: "/admin/solicitudes", label: "Solicitudes" },
    { href: "/admin/problematicas", label: "Problemáticas" },
    { href: "/admin/oferta", label: "Oferta" },
  ],
};

/** Menú por rol. La clave coincide con el tipo `Role`. */
export const NAVIGATION: Record<Role, NavSection[]> = {
  // --- Portal del alumno: aula virtual, información académica y trámites ---
  alumno: [
    {
      items: [{ title: "Inicio", href: "/alumno", icon: LayoutDashboard,
          description: "Resumen de tu día y avisos",
          help: ["Ver qué clase tienes ahora y qué entrega vence primero", "Revisar los avisos y fechas de la UdeG", "Ir rápido a tus clases, horario y trámites"],
        },
        { title: "Correo", href: "/alumno/correo", icon: Mail,
          description: "Correos entre personas y del sistema",
          help: ["Leer los correos de otras personas y los avisos del sistema", "Escribirle a una o varias personas y adjuntar archivos", "Responder un correo o revisar lo que enviaste"],
        }],
    },
    {
      label: "Aula virtual",
      items: [
        { title: "Mis clases", href: "/alumno/clases", icon: BookOpen,
          description: "Tus materias, avisos y tareas",
          help: ["Entrar a una materia para ver avisos del profesor", "Abrir una tarea, descargar el material y entregar tu trabajo", "Ver tus calificaciones de cada actividad"],
        },
        { title: "Pendientes", href: "/alumno/pendientes", icon: ListChecks,
          description: "Lo que tienes por entregar",
          help: ["Ver todas tus tareas de todas las materias en una lista", "Separarlas en por entregar, vencidas, en revisión y calificadas", "Abrir una tarea para entregarla"],
        },
        { title: "Calificaciones", href: "/alumno/calificaciones", icon: ClipboardCheck,
          description: "Cómo vas en cada materia",
          help: ["Ver tu promedio actual en cada materia", "Revisar tu promedio del semestre"],
        },
      ],
    },
    {
      label: "Información académica",
      items: [
        { title: "Horario", href: "/alumno/horario", icon: CalendarDays,
          description: "Tus clases de la semana",
          help: ["Ver a qué hora y en qué aula es cada clase", "Consultar profesor, NRC y créditos de tus materias"],
        },
        { title: "Kardex y promedios", href: "/alumno/kardex", icon: GraduationCap,
          description: "Tu historial de calificaciones",
          help: ["Ver tu promedio general y tus créditos aprobados", "Revisar las calificaciones de semestres anteriores"],
        },
        { title: "Malla curricular", href: "/alumno/malla", icon: Network,
          description: "Todas las materias de tu carrera",
          help: ["Ver qué materias ya aprobaste, cuáles cursas y cuáles siguen", "Saber qué materias necesitas antes de inscribir otra"],
        },
      ],
    },
    {
      label: "Inscripción",
      items: [{ title: "Armar horario", href: "/alumno/registro", icon: CalendarPlus,
          description: "Tu turno y el registro de materias",
          help: ["Ver cuándo empieza tu turno (por promedio o por rifa en primer semestre)", "Agregar un grupo por materia sin que choque tu horario", "Agendar tu selección en tu turno o soltar un grupo"],
        }],
    },
    {
      label: "Servicios",
      items: [
        { title: "Trámites", href: "/alumno/tramites", icon: FileText,
          description: "Constancias, kardex y altas o bajas",
          help: ["Pedir constancias, kardex certificado o altas y bajas de materias", "Solicitar artículos 33, 34 y 35 si adeudas materias", "Ver en qué va cada solicitud y descargar tu documento"],
        },
        { title: "Colegiatura", href: "/alumno/colegiatura", icon: Wallet,
          description: "Tu orden de pago del calendario",
          help: ["Ver cuánto pagas y hasta cuándo", "Pagar o reportar tu pago", "Descargar tu orden o tu comprobante"],
        },
        { title: "Mapa del campus", href: "/alumno/mapa", icon: MapPinned,
          description: "Dónde estás y cómo llegar",
          help: ["Ver en el mapa dónde estás en tiempo real", "Buscar un módulo o servicio y ver qué tan lejos está", "Abrir la ruta a pie hasta tu salón"],
        },
        { title: "Mi tutor", href: "/alumno/tutor", icon: UsersRound,
          description: "Quién es tu tutor y cómo contactarlo",
          help: ["Ver los datos de tu tutor", "Enviarle un mensaje"],
        },
        { title: "Mi perfil", href: "/alumno/perfil", icon: UserRoundCog,
          description: "Tus datos y tu contraseña",
          help: ["Actualizar tu correo y teléfono de contacto", "Cambiar tu contraseña"],
        },
      ],
    },
    {
      label: "Ayuda",
      items: [
        {
          title: "Guía",
          href: "/alumno/guia",
          icon: LifeBuoy,
          description: "Cómo usar el sistema, paso a paso",
          help: ["Ver el recorrido guiado otra vez", "Seguir paso a paso las tareas más comunes", "Conocer qué hay en cada sección del menú"],
        },
      ],
    },
  ],

  // --- Portal del profesor: clases, tareas, horario y evaluación ---
  profesor: [
    {
      items: [{ title: "Inicio", href: "/profesor", icon: LayoutDashboard,
          description: "Resumen de tus grupos y avisos",
          help: ["Ver qué entregas faltan por calificar", "Revisar tus clases de hoy y las fechas próximas", "Leer los avisos y fechas de la UdeG"],
        },
        { title: "Correo", href: "/profesor/correo", icon: Mail,
          description: "Correos entre personas y del sistema",
          help: ["Leer los correos de otras personas y los avisos del sistema", "Escribirle a una o varias personas y adjuntar archivos", "Responder un correo o revisar lo que enviaste"],
        }],
    },
    {
      label: "Aula virtual",
      items: [
        { title: "Asignaciones", href: "/profesor/asignaciones", icon: CalendarCheck,
          description: "Grupos que te asignaron",
          help: ["Aceptar un grupo o proponer otro horario", "Ver la respuesta de Control Escolar a tu propuesta", "Crear el tablón cuando cierre el registro"],
        },
        { title: "Mis clases", href: "/profesor/clases", icon: BookOpen,
          description: "Tus grupos y su aula virtual",
          help: ["Entrar al aula de cada grupo y cambiar su portada", "Publicar avisos para tus alumnos", "Ver la lista de alumnos de cada grupo"],
        },
        { title: "Tareas", href: "/profesor/tareas", icon: ListChecks,
          description: "Crear y calificar actividades",
          help: ["Crear una actividad en línea o presencial", "Calificar las entregas pendientes", "Ver qué actividades están próximas o cerradas"],
        },
        { title: "Horario", href: "/profesor/horario", icon: CalendarDays,
          description: "Tus clases de la semana",
          help: ["Ver a qué hora y en qué aula das cada clase", "Revisar tus horas frente a grupo"],
        },
      ],
    },
    {
      label: "Evaluación",
      items: [
        { title: "Calificaciones", href: "/profesor/calificaciones", icon: ClipboardCheck,
          description: "Libreta y promedios por grupo",
          help: ["Ver la libreta de calificaciones de un grupo", "Revisar los promedios finales", "Descargar la libreta en CSV"],
        },
        { title: "Alumnos", href: "/profesor/alumnos", icon: Users,
          description: "Todos tus alumnos",
          help: ["Buscar a un alumno por nombre o código", "Ver quién está en riesgo de reprobar"],
        },
      ],
    },
    {
      label: "Ayuda",
      items: [
        {
          title: "Guía",
          href: "/profesor/guia",
          icon: LifeBuoy,
          description: "Cómo usar el sistema, paso a paso",
          help: ["Ver el recorrido guiado otra vez", "Seguir paso a paso las tareas más comunes", "Conocer qué hay en cada sección del menú"],
        },
      ],
    },
  ],

  // --- Portal administrativo: solicitudes y problemáticas escolares ---
  admin: [
    {
      items: [{ title: "Inicio", href: "/admin", icon: LayoutDashboard,
          description: "Resumen de solicitudes y casos",
          help: ["Ver las solicitudes más urgentes", "Revisar los casos por atender y los alumnos en riesgo", "Leer los avisos y fechas de la UdeG"],
        },
        { title: "Correo", href: "/admin/correo", icon: Mail,
          description: "Correos entre personas y del sistema",
          help: ["Leer los correos de otras personas y los avisos del sistema", "Escribirle a una o varias personas y adjuntar archivos", "Responder un correo o revisar lo que enviaste"],
        }],
    },
    {
      label: "Gestión",
      items: [
        { title: "Solicitudes", href: "/admin/solicitudes", icon: Inbox,
          description: "Trámites que enviaron los alumnos",
          help: ["Tomar una solicitud para revisarla", "Aprobarla o rechazarla con un motivo", "Validar altas y bajas de materias"],
        },
        { title: "Situación escolar", href: "/admin/situacion", icon: Scale,
          description: "Artículos 33, 34 y 35 y bajas",
          help: ["Ver quién adeuda materias", "Aplicar una baja o regresar a un alumno a activo", "Revisar el historial de cambios de cada alumno"],
        },
        { title: "Colegiaturas", href: "/admin/colegiaturas", icon: Wallet,
          description: "Órdenes de pago y conciliación",
          help: ["Definir importes y fecha límite y emitir las órdenes", "Conciliar pagos o registrar pagos en ventanilla", "Dar prórrogas y condonar"],
        },
        { title: "Noticias", href: "/admin/noticias", icon: Newspaper,
          description: "Carrusel del inicio de sesión",
          help: ["Publicar una noticia con su enlace", "Ocultar o borrar las que ya no apliquen"],
        },
        { title: "Problemáticas", href: "/admin/problematicas", icon: ShieldAlert,
          description: "Casos de alumnos y seguimiento",
          help: ["Abrir un caso de tutoría, coordinación o control escolar", "Registrar notas y darle seguimiento", "Ver alumnos en riesgo y resolver casos"],
        },
      ],
    },
    {
      label: "Oferta y registro",
      items: [
        { title: "Oferta académica", href: "/admin/oferta", icon: LayoutGrid,
          description: "Grupos del calendario desde la malla",
          help: ["Crear uno o varios grupos con cupo, profesor y horario", "Ver qué profesores aceptaron su grupo", "Aceptar o rechazar propuestas de horario"],
        },
        { title: "Registro y turnos", href: "/admin/registro", icon: CalendarClock,
          description: "Periodos de registro y turnos",
          help: ["Programar cuándo abre el registro y cuántos lugares se liberan", "Generar los turnos por promedio y rifa", "Cerrar un periodo para que los profesores creen sus tableros"],
        },
      ],
    },
    {
      label: "Ayuda",
      items: [
        {
          title: "Guía",
          href: "/admin/guia",
          icon: LifeBuoy,
          description: "Cómo usar el sistema, paso a paso",
          help: ["Ver el recorrido guiado otra vez", "Seguir paso a paso las tareas más comunes", "Conocer qué hay en cada sección del menú"],
        },
      ],
    },
  ],
};
