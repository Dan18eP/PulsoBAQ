FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.20.0 --activate
WORKDIR /app

# Instalar dependencias reproducibles usando pnpm-lock.yaml
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
COPY apps/api/src/infrastructure/wdk/package.json apps/api/src/infrastructure/wdk/package-lock.json ./apps/api/src/infrastructure/wdk/
RUN pnpm install --frozen-lockfile --network-concurrency 4 --fetch-timeout 180000 --fetch-retries 5

# Instalar WDK desde su lockfile independiente.
RUN npm ci --prefix apps/api/src/infrastructure/wdk --workspaces=false --omit=dev --no-audit --no-fund

# Copiar código fuente limpio y artefactos de datos necesarios en runtime/build
COPY apps ./apps
COPY data/open_data/arroyos.geojson data/open_data/bomberos.geojson data/open_data/planes_comunitarios.json ./data/open_data/
COPY data/clean/guia_ciudadana_amenazas.json ./data/clean/

# Compilar y reutilizar las dependencias de WDK desde el código emitido.
RUN pnpm --filter @pulsobq/web build && pnpm --filter @pulsobq/api build && \
    ln -s ../../../src/infrastructure/wdk/node_modules apps/api/dist/infrastructure/wdk/node_modules

ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "apps/api/dist/server.js"]
