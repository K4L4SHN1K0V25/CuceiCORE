/**
 * Layout del grupo de rutas `(auth)`.
 *
 * Los paréntesis hacen que "(auth)" NO forme parte de la URL: la página vive
 * en "/login". Divide la pantalla en dos columnas:
 *  - Izquierda (solo ≥ lg): panel institucional con los servicios que ofrece
 *    la plataforma.
 *  - Derecha: el contenido de la página (formulario de acceso), centrado.
 * En pantallas pequeñas solo se muestra la columna derecha.
 */
import { BookOpen, FileText, GraduationCap } from "lucide-react";

import { BrandLogo } from "@/components/layout/brand-logo";
import { siteConfig } from "@/config/site";

/** Servicios destacados en el panel institucional. */
const HIGHLIGHTS = [
  { icon: BookOpen, title: "Aula virtual", text: "Clases, tareas y calificaciones en un solo lugar." },
  { icon: FileText, title: "Trámites en línea", text: "Solicita constancias, kardex y altas/bajas." },
  { icon: GraduationCap, title: "Información académica", text: "Horario, créditos, promedios y malla curricular." },
];

/** Estructura de dos columnas que envuelve la página de acceso (`children`). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      {/* Panel institucional (oculto en móviles) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-primary p-10 text-primary-foreground lg:flex">
        {/* Círculos decorativos semitransparentes de fondo */}
        <div aria-hidden className="absolute -top-24 -right-24 size-80 rounded-full bg-white/10" />
        <div aria-hidden className="absolute -bottom-32 -left-16 size-96 rounded-full bg-white/5" />

        {/* Se invierten los colores del logo para que contraste sobre el fondo primario */}
        <BrandLogo showSubtitle className="relative [&>span:first-child]:bg-primary-foreground [&>span:first-child]:text-primary [&_.text-muted-foreground]:text-primary-foreground/70" />

        <div className="relative flex max-w-md flex-col gap-8">
          <h2 className="font-heading text-3xl leading-tight font-semibold">
            Todos tus servicios académicos, en un solo lugar.
          </h2>
          <ul className="flex flex-col gap-5">
            {HIGHLIGHTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm text-primary-foreground/75">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-primary-foreground/70">{siteConfig.institution}</p>
      </aside>

      {/* Columna del formulario */}
      <main className="flex items-center justify-center p-4 sm:p-8">{children}</main>
    </div>
  );
}
