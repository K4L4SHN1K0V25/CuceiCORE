/**
 * Configuración de ESLint (formato "flat config").
 *
 * Se ejecuta con `npm run lint` y aplica las reglas recomendadas por Next.js:
 *  - core-web-vitals: buenas prácticas de rendimiento y accesibilidad.
 *  - typescript: reglas específicas para código TypeScript.
 */
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Carpetas y archivos que ESLint no debe analizar: salidas de compilación
  // y el archivo de tipos que Next.js genera automáticamente.
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
