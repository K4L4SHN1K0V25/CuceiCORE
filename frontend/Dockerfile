# =============================================================================
# Dockerfile del frontend de CuceiCORE (Next.js)
#
# Construcción en varias etapas (multi-stage) para que la imagen final solo
# contenga lo indispensable para ejecutar la app:
#   1. deps    → instala dependencias de npm (se cachea mientras no cambie package-lock).
#   2. dev     → entorno de desarrollo con recarga en caliente (usado por el perfil "dev").
#   3. builder → compila la app (`next build`) en modo standalone.
#   4. e2e     → prueba de flujos contra el servicio en ejecución (perfil "test").
#   5. runner  → imagen de producción mínima que ejecuta `node server.js`.
# =============================================================================

# Versión LTS de Node sobre Alpine (imagen base pequeña).
ARG NODE_VERSION=24-alpine

# -----------------------------------------------------------------------------
# Etapa 1: dependencias
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS deps
# libc6-compat: algunas dependencias nativas de Next la requieren en Alpine.
RUN apk add --no-cache libc6-compat
WORKDIR /app
# Se copian solo los manifiestos para aprovechar la caché de capas de Docker.
COPY package.json package-lock.json ./
# `npm ci` instala exactamente lo que dicta package-lock.json.
RUN npm ci

# -----------------------------------------------------------------------------
# Etapa 2: desarrollo (hot reload). El código se monta como volumen desde
# docker-compose, por lo que aquí solo se preparan las dependencias.
# -----------------------------------------------------------------------------
FROM deps AS dev
ENV NEXT_TELEMETRY_DISABLED=1
EXPOSE 3000
# `--hostname 0.0.0.0` permite acceder al servidor desde fuera del contenedor.
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]

# -----------------------------------------------------------------------------
# Etapa 3: compilación de producción
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Tras compilar se quitan del standalone `sharp` y sus binarios (`@img`): la
# app no optimiza imágenes (`images.unoptimized` en next.config.ts). Se hace
# aquí y no en la etapa final porque borrar archivos en una capa posterior no
# reduce el tamaño de la imagen.
RUN npm run build \
 && rm -rf .next/standalone/node_modules/sharp .next/standalone/node_modules/@img

# -----------------------------------------------------------------------------
# Etapa 4: prueba de flujos de punta a punta (perfil "test" de docker-compose).
# Reutiliza las dependencias de `deps` (jose y el serializador de React que
# usa Next) y solo copia los scripts; se conecta al servicio `frontend`.
# -----------------------------------------------------------------------------
FROM deps AS e2e
COPY scripts ./scripts
CMD ["node", "scripts/e2e/flujos.mjs"]

# -----------------------------------------------------------------------------
# Etapa 5: ejecución (imagen final)
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Usuario sin privilegios: buena práctica de seguridad para contenedores.
# También se quitan npm, npx, corepack y yarn: no se usan para ejecutar la app
# y, sin ellos, el contenedor ofrece menos herramientas a un atacante.
# Por último se crea /app/data, la carpeta de la base simulada persistente
# (se monta como volumen): al crearla con dueño `nextjs`, el volumen nuevo
# hereda esos permisos y el proceso puede escribir en él.
RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
           /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg \
 && mkdir -p /app/data && chown nextjs:nodejs /app/data

# Archivos estáticos públicos (imágenes, íconos).
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# Servidor standalone + dependencias mínimas trazadas por Next.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
# Recursos estáticos compilados (JS/CSS); standalone no los incluye por defecto.
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
# Docker marca el contenedor como "healthy" cuando /api/health responde 200.
# Se usa `fetch` de Node porque la imagen Alpine no incluye curl.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server.js"]
