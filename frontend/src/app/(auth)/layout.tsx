/**
 * Layout del grupo de rutas `(auth)` (la página vive en "/login").
 *
 * Diseño estilo Apple (igual al mockup "Login" del canvas):
 *  - Fondo marino UdeG con un degradado radial. A la izquierda, la marca, el
 *    titular "Tus clases y trámites, en un solo lugar." y las noticias de la
 *    UdeG como tarjetas de vidrio que rotan.
 *  - A la derecha, una hoja blanca de 480px con esquinas de 28px y sombra
 *    profunda que contiene el formulario; entra de lado con resorte.
 *  - Móvil: la marca y el titular arriba, la hoja del formulario sube desde
 *    abajo y las noticias quedan al final.
 * Los avisos internos (fechas de trámites) solo se ven tras iniciar sesión.
 * `data-portal="acceso"` activa los tokens del sistema visual (Inter y
 * grises neutros) en globals.css.
 */
import { LionMark } from "@/components/brand/lion-mark";
import { NewsCarousel } from "@/components/auth/news-carousel";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { siteConfig } from "@/config/site";
import { getPublicNews } from "@/services/news";

/** Marca: león sobre cuadro dorado y el nombre del sistema. */
function Brand() {
  return (
    <div className="flex items-center gap-3">
      <span className="flex size-10 items-center justify-center rounded-[11px] bg-[#e3b23c]">
        <LionMark className="size-7" />
      </span>
      <span className="text-[17px] font-semibold tracking-[-0.01em] text-white">CuceiCORE</span>
    </div>
  );
}

/** Estructura de la pantalla de acceso que envuelve el formulario (`children`). */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const news = await getPublicNews();
  return (
    <div
      data-portal="acceso"
      className="flex min-h-svh flex-col bg-[#0b1e3f] bg-[radial-gradient(1200px_600px_at_20%_10%,#16386e_0%,#0b1e3f_60%)] lg:flex-row"
    >
      {/* ---------- Panel institucional ---------- */}
      <aside className="flex flex-col justify-between gap-8 px-6 pt-8 pb-10 sm:px-10 lg:flex-1 lg:p-14">
        <Brand />
        <div className="st-stagger flex max-w-[560px] flex-col gap-5">
          <p className="hidden text-[13px] font-semibold tracking-[0.04em] text-[#e3b23c] lg:block">AVISOS INSTITUCIONALES</p>
          <h1 className="text-[34px] leading-[1.06] font-bold tracking-[-0.03em] text-white sm:text-[44px] lg:text-[52px]">
            Tus clases y trámites, en un solo lugar.
          </h1>
          <p className="text-[15px] leading-normal text-[#c3cde0] sm:text-[17px]">Ingeniería en Computación · CUCEI</p>
          {/* En escritorio las noticias van aquí; en móvil, debajo del formulario */}
          <div className="mt-3 hidden lg:block">
            <NewsCarousel news={news} />
          </div>
        </div>
        <p className="hidden text-xs text-[#8d9bb5] lg:block">Universidad de Guadalajara · {siteConfig.institution}</p>
      </aside>

      {/* ---------- Hoja del formulario ---------- */}
      <main className="st-auth-panel relative flex flex-1 flex-col justify-center gap-7 rounded-t-[28px] bg-card px-6 pt-14 pb-10 text-card-foreground shadow-[0_-20px_60px_rgb(0_0_0/25%)] sm:px-14 lg:w-[480px] lg:flex-none lg:rounded-l-[28px] lg:rounded-tr-none lg:shadow-[-20px_0_60px_rgb(0_0_0/25%)]">
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>
        {children}
      </main>

      {/* Móvil: noticias al final, sobre el fondo marino */}
      <section className="bg-card px-6 pb-10 sm:px-14 lg:hidden">
        <div className="rounded-[20px] bg-[#0b1e3f] bg-[radial-gradient(600px_300px_at_20%_0%,#16386e_0%,#0b1e3f_70%)] p-5">
          <p className="mb-3 text-xs font-semibold tracking-[0.04em] text-[#e3b23c]">AVISOS INSTITUCIONALES</p>
          <NewsCarousel news={news} />
        </div>
      </section>
    </div>
  );
}
