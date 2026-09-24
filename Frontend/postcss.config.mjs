/**
 * Configuración de PostCSS.
 *
 * Next.js procesa los archivos CSS con PostCSS. El plugin de Tailwind CSS v4
 * lee `src/app/globals.css`, detecta las clases usadas en el código y genera
 * únicamente el CSS necesario.
 */
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
