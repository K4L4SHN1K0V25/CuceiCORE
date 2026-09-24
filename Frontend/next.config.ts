/**
 * Configuración de Next.js.
 */
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "standalone" genera en `.next/standalone` un servidor mínimo (server.js)
  // con solo las dependencias necesarias. Así la imagen Docker de producción
  // no necesita copiar todo `node_modules` y resulta mucho más ligera.
  output: "standalone",
};

export default nextConfig;
