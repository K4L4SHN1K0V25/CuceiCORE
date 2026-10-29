/**
 * Definición del menú lateral (sidebar) para cada rol.
 *
 * El layout compartido (`AppShell`) lee esta configuración para pintar la
 * navegación, de modo que agregar un módulo nuevo solo requiere añadir una
 * entrada aquí. Si una ruta del menú no tiene una página creada en
 * `src/app`, Next.js muestra la página 404 (`src/app/not-found.tsx`).
 */
import type { LucideIcon } from "lucide-react";
import {
  BookOpen,
  CalendarDays,
  CalendarPlus,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Network,
  ShieldAlert,
  UserRoundCog,
  Users,
  UsersRound,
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
  ],
};

/** Menú por rol. La clave coincide con el tipo `Role`. */
export const NAVIGATION: Record<Role, NavSection[]> = {
  // --- Portal del alumno: aula virtual, información académica y trámites ---
  alumno: [
    {
      items: [{ title: "Inicio", href: "/alumno", icon: LayoutDashboard }],
    },
    {
      label: "Aula virtual",
      items: [
        { title: "Mis clases", href: "/alumno/clases", icon: BookOpen },
        { title: "Pendientes", href: "/alumno/pendientes", icon: ListChecks },
        { title: "Calificaciones", href: "/alumno/calificaciones", icon: ClipboardCheck },
      ],
    },
    {
      label: "Información académica",
      items: [
        { title: "Horario", href: "/alumno/horario", icon: CalendarDays },
        { title: "Kardex y promedios", href: "/alumno/kardex", icon: GraduationCap },
        { title: "Malla curricular", href: "/alumno/malla", icon: Network },
      ],
    },
    {
      label: "Inscripción",
      items: [{ title: "Armar horario", href: "/alumno/registro", icon: CalendarPlus }],
    },
    {
      label: "Servicios",
      items: [
        { title: "Trámites", href: "/alumno/tramites", icon: FileText },
        { title: "Mi tutor", href: "/alumno/tutor", icon: UsersRound },
        { title: "Mi perfil", href: "/alumno/perfil", icon: UserRoundCog },
      ],
    },
  ],

  // --- Portal del profesor: clases, tareas, horario y evaluación ---
  profesor: [
    {
      items: [{ title: "Inicio", href: "/profesor", icon: LayoutDashboard }],
    },
    {
      label: "Aula virtual",
      items: [
        { title: "Mis clases", href: "/profesor/clases", icon: BookOpen },
        { title: "Tareas", href: "/profesor/tareas", icon: ListChecks },
        { title: "Horario", href: "/profesor/horario", icon: CalendarDays },
      ],
    },
    {
      label: "Evaluación",
      items: [
        { title: "Calificaciones", href: "/profesor/calificaciones", icon: ClipboardCheck },
        { title: "Alumnos", href: "/profesor/alumnos", icon: Users },
      ],
    },
  ],

  // --- Portal administrativo: solicitudes y problemáticas escolares ---
  admin: [
    {
      items: [{ title: "Inicio", href: "/admin", icon: LayoutDashboard }],
    },
    {
      label: "Gestión",
      items: [
        { title: "Solicitudes", href: "/admin/solicitudes", icon: Inbox },
        { title: "Problemáticas", href: "/admin/problematicas", icon: ShieldAlert },
      ],
    },
  ],
};
