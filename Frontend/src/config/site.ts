/**
 * Configuración global del sitio.
 *
 * Centraliza textos y metadatos que se reutilizan en varias partes de la app
 * (título de la pestaña, encabezados, pie de página) para no repetirlos.
 */
export const siteConfig = {
  /** Nombre corto de la plataforma. */
  name: "CuceiCORE",
  /** Descripción usada en los metadatos (SEO) y en la pantalla de bienvenida. */
  description:
    "Sistema unificado de servicios académicos, trámites y aula virtual (LMS) del CUCEI.",
  /** Institución a la que pertenece la plataforma. */
  institution: "Centro Universitario de Ciencias Exactas e Ingenierías",
  /** Carrera piloto: por alcance del proyecto solo se modela esta carrera. */
  pilotProgram: "Ingeniería en Computación",
} as const;
