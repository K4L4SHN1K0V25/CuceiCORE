/** Noticia del carrusel público del inicio de sesión (`core.news`). */
export interface NewsItem {
  id: string;
  /** Sección de la noticia (etiqueta visible). */
  section: string;
  title: string;
  summary: string;
  /** Enlace a la nota completa (se abre en otra pestaña). */
  href: string;
  isPublished: boolean;
}
