FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.20.0 --activate
WORKDIR /app

# Instalar dependencias reproducibles usando pnpm-lock.yaml
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
RUN pnpm install --frozen-lockfile --network-concurrency 4 --fetch-timeout 180000 --fetch-retries 5

# Copiar código fuente limpio y artefactos de datos necesarios en runtime/build
COPY apps ./apps
COPY data/open_data/arroyos.geojson data/open_data/bomberos.geojson ./data/open_data/
COPY data/clean/guia_ciudadana_amenazas.json ./data/clean/

# Compilar frontend + backend sin depender de node_modules previos ni módulos opcionales WDK/P2P
RUN pnpm --filter @pulsobq/web build && pnpm --filter @pulsobq/api build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "apps/api/dist/server.js"]
