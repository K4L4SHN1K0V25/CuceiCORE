/**
 * Layout raíz de la aplicación (App Router).
 *
 * Envuelve TODAS las páginas: define el idioma, las fuentes, los metadatos
 * globales y los proveedores de contexto. Es un Server Component; la lógica
 * de cliente vive en `components/providers.tsx`.
 */
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { Providers } from "@/components/providers";
import { siteConfig } from "@/config/site";
import "./globals.css";

// Fuente principal. Se expone como variable CSS `--font-sans`, que Tailwind
// usa para la utilidad `font-sans` (ver `@theme` en globals.css).
const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

// Fuente monoespaciada (códigos, matrículas, etc.).
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Metadatos: `template` agrega " | CuceiCORE" al título de cada página.
export const metadata: Metadata = {
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
};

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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
