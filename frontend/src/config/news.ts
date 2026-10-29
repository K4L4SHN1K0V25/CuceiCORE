/**
 * Noticias públicas de la UdeG para el carrusel del login.
 *
 * El login es público: aquí solo va información general y abierta (la misma
 * que publica la universidad en sus portales), nunca avisos internos; esos
 * viven en `config/notices.ts` y solo se ven después de iniciar sesión.
 *
 * Datos de EJEMPLO con temas generales; cada noticia enlaza al portal oficial
 * donde están las publicaciones reales.
 * @backend pendiente: se podría alimentar con el RSS/API de noticias de la UdeG.
 */
import type { LucideIcon } from "lucide-react";
import { Award, BookOpenCheck, Briefcase, FlaskConical, Globe2, Trophy } from "lucide-react";

export interface NewsItem {
  id: string;
  /** Sección de la noticia (etiqueta visible). */
  section: string;
  title: string;
  summary: string;
  /** Enlace a la fuente oficial (se abre en otra pestaña). */
  href: string;
  icon: LucideIcon;
}

/** Portal oficial de noticias (enlace "Ver más noticias"). */
export const NEWS_PORTAL = "https://www.udg.mx/es/noticias";

export const NEWS: NewsItem[] = [
  {
    id: "becas",
    section: "Becas",
    title: "Convocatorias de becas y apoyos para estudiantes",
    summary: "Consulta las becas vigentes, sus requisitos y fechas de registro en el portal de la universidad.",
    href: NEWS_PORTAL,
    icon: Award,
  },
  {
    id: "investigacion",
    section: "Investigación",
    title: "Proyectos de investigación en CUCEI",
    summary: "Estudiantes y académicos del centro desarrollan proyectos de ciencia e ingeniería.",
    href: "https://www.cucei.udg.mx",
    icon: FlaskConical,
  },
  {
    id: "empleo",
    section: "Vinculación",
    title: "Prácticas profesionales y bolsa de trabajo",
    summary: "Opciones de prácticas, servicio social y vacantes para estudiantes y egresados.",
    href: NEWS_PORTAL,
    icon: Briefcase,
  },
  {
    id: "movilidad",
    section: "Internacional",
    title: "Movilidad e intercambio académico",
    summary: "Programas para estudiar un periodo en otra universidad del país o del extranjero.",
    href: NEWS_PORTAL,
    icon: Globe2,
  },
  {
    id: "deporte",
    section: "Deporte y cultura",
    title: "Actividades deportivas y culturales",
    summary: "Torneos, talleres y eventos abiertos a la comunidad universitaria.",
    href: NEWS_PORTAL,
    icon: Trophy,
  },
  {
    id: "bibliotecas",
    section: "Servicios",
    title: "Bibliotecas y recursos digitales",
    summary: "Acceso a bases de datos, libros electrónicos y espacios de estudio.",
    href: NEWS_PORTAL,
    icon: BookOpenCheck,
  },
];
