/**
 * Layout raíz de la aplicación (App Router).
 *
 * Envuelve TODAS las páginas: define el idioma, las fuentes, los metadatos
 * globales y los proveedores de contexto. Es un Server Component; la lógica
 * de cliente vive en `components/providers.tsx`.
 */
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Inter, Manrope, Space_Grotesk } from "next/font/google";

import { Providers } from "@/components/providers";
import { siteConfig } from "@/config/site";
import "./globals.css";

// Tipografía juvenil pero técnica (ver globals.css):
// - Manrope: interfaz y texto. Geométrica y amable, muy legible en tamaños chicos.
const manrope = Manrope({
  variable: "--font-sans",
  subsets: ["latin"],
});

// - Space Grotesk: títulos y cifras. Grotesca con rasgos "de ingeniería"
//   (terminales rectos, números con carácter) sin sentirse formal.
const spaceGrotesk = Space_Grotesk({
  variable: "--font-display",
  subsets: ["latin"],
});

// - Inter: fuente del portal del alumno (diseño estilo Apple). Solo se usa
//   dentro de ese portal, que la activa con sus propios tokens en globals.css.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// - IBM Plex Mono: códigos, NRC y folios (caracteres inequívocos: 0/O, 1/l).
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

// Metadatos: `template` agrega " | CuceiCORE" al título de cada página.
export const metadata: Metadata = {
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
};

// `viewportFit: "cover"` activa env(safe-area-inset-*) en iPhone con muesca;
// la barra inferior móvil lo usa para no quedar bajo la barra de gestos.
export const viewport: Viewport = { viewportFit: "cover" };

/**
 * Estructura HTML base de todas las páginas. Aplica las variables de las
 * fuentes en <html> y envuelve el contenido (`children`) con los proveedores
 * globales (tema, tooltips y notificaciones).
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // `suppressHydrationWarning` es necesario porque next-themes modifica la
    // clase de <html> en el cliente antes de que React hidrate.
    <html
      lang="es"
      suppressHydrationWarning
      className={`${manrope.variable} ${spaceGrotesk.variable} ${inter.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
