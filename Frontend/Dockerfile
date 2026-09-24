# =============================================================================
# Dockerfile del frontend de CuceiCORE (Next.js)
#
# Construcción en varias etapas (multi-stage) para que la imagen final solo
# contenga lo indispensable para ejecutar la app:
#   1. deps    → instala dependencias de npm (se cachea mientras no cambie package-lock).
#   2. dev     → entorno de desarrollo con recarga en caliente (usado por el perfil "dev").
#   3. builder → compila la app (`next build`) en modo standalone.
#   4. runner  → imagen de producción mínima que ejecuta `node server.js`.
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
RUN npm run build

# -----------------------------------------------------------------------------
# Etapa 4: ejecución (imagen final)
# -----------------------------------------------------------------------------
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Usuario sin privilegios: buena práctica de seguridad para contenedores.
RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# Archivos estáticos públicos (imágenes, íconos).
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# Servidor standalone + dependencias mínimas trazadas por Next.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
# Recursos estáticos compilados (JS/CSS); standalone no los incluye por defecto.
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
