FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@11.20.0 --activate
WORKDIR /app

# Instalar dependencias del workspace
COPY package.json pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/
RUN pnpm install --frozen-lockfile=false

# Copiar código fuente y compilar frontend + backend
COPY apps ./apps
COPY data/open_data/arroyos.geojson data/open_data/bomberos.geojson ./data/open_data/
COPY data/clean/guia_ciudadana_amenazas.json ./data/clean/
RUN pnpm --filter @pulsobq/web build && pnpm --filter @pulsobq/api build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "apps/api/dist/server.js"]
