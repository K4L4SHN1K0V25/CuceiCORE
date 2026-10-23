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
import { BrandLogo } from "@/components/layout/brand-logo";
import { siteConfig } from "@/config/site";

/** Servicios destacados en el panel institucional. */
const HIGHLIGHTS = [
  { title: "Aula virtual", text: "Clases, tareas y calificaciones en un solo lugar." },
  { title: "Trámites en línea", text: "Solicita constancias, kardex y altas/bajas." },
  { title: "Información académica", text: "Horario, créditos, promedios y malla curricular." },
];

/** Estructura de dos columnas que envuelve la página de acceso (`children`). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      {/* Panel de marca (oculto en móviles): video del león en loop.
          - `dark`: paleta oscura solo aquí (el panel se ve igual en ambos temas).
          - El póster es también el fondo CSS: se ve mientras carga el video y es lo
            único que aparece con prefers-reduced-motion (el video se oculta).
          - object-[92%_center]: el video es horizontal y el panel vertical; se
            recorta hacia la derecha para conservar la cara del león, que mira
            hacia el formulario. */}
      <aside className="dark relative hidden flex-col justify-between overflow-hidden bg-sidebar bg-[url(/brand/leon-login-poster.webp)] bg-cover bg-[position:92%_center] p-10 text-foreground lg:flex">
        <video
          autoPlay
          muted
          loop
          playsInline
          aria-hidden
          poster="/brand/leon-login-poster.webp"
          className="absolute inset-0 size-full object-cover object-[92%_center] motion-reduce:hidden"
        >
          {/* WebM ligero (≈1.4 MB) primero; MP4 original como respaldo (Safari antiguo) */}
          <source src="/brand/leon-login.webm" type="video/webm" />
          <source src="/brand/leon-login.mp4" type="video/mp4" />
        </video>
        {/* Velo para legibilidad: oscurece arriba (título) y abajo (lista) y deja libre al león */}
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(to_bottom,var(--sidebar)_0%,transparent_38%,transparent_55%,var(--sidebar)_92%)] opacity-90" />

        <div className="stagger relative flex flex-col gap-8">
          <BrandLogo showSubtitle />
          <h2 className="max-w-md font-heading text-4xl leading-tight font-bold tracking-tight">
            Todo tu semestre, <span className="text-highlight">en un solo lugar.</span>
          </h2>
        </div>

        {/* Lista numerada en fila, sobre la parte baja oscurecida */}
        <div className="relative flex flex-col gap-4">
          <ol className="grid grid-cols-3 gap-4 border-t border-border pt-4">
            {HIGHLIGHTS.map(({ title, text }, i) => (
              <li key={title} className="flex flex-col gap-1">
                <span className="font-mono text-sm text-highlight tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                <p className="font-semibold">{title}</p>
                <p className="text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground">{siteConfig.institution}</p>
        </div>
      </aside>

      {/* Columna del formulario */}
      <main className="flex items-center justify-center p-4 sm:p-8">{children}</main>
    </div>
  );
}
