/**
 * Configuración de Next.js.
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "standalone" genera en `.next/standalone` un servidor mínimo (server.js)
  // con solo las dependencias necesarias. Así la imagen Docker de producción
  // no necesita copiar todo `node_modules` y resulta mucho más ligera.
  output: "standalone",

  images: {
    // La app no usa `next/image`: se desactiva el optimizador de imágenes
    // para que el servidor nunca necesite `sharp`. El Dockerfile quita
    // `sharp` y sus binarios (`@img`) del standalone, ~19 MB menos.
    unoptimized: true,
  },

  experimental: {
    serverActions: {
      // Tamaño máximo del cuerpo de una Server Action (por defecto 1 MB). La
      // entrega de tareas acepta hasta 5 MB de archivos (ver
      // `MAX_SUBMISSION_BYTES` en `config/lms.ts`); el margen extra
      // cubre los demás campos del formulario.
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
