# Dos imágenes de una misma receta: `api` (también el proceso de tareas) y `web`.
FROM node:24-alpine AS base
WORKDIR /app

FROM base AS build
COPY package.json package-lock.json tsconfig.base.json turbo.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/contracts/package.json packages/contracts/
RUN npm ci --no-audit --no-fund
COPY packages packages
RUN npm run build -w @athenea/contracts

FROM build AS build-api
COPY apps/api apps/api
RUN npm run build -w @athenea/api

FROM base AS api
ENV NODE_ENV=production
COPY --from=build-api /app/node_modules node_modules
COPY --from=build-api /app/packages packages
COPY --from=build-api /app/apps/api apps/api
COPY deploy/salud.sh /salud.sh
RUN mkdir -p /media && chown node /media
WORKDIR /app/apps/api
USER node
# De qué cambio salió. Al final, para no compilar de nuevo por esto
ARG COMMIT
ENV COMMIT=$COMMIT
CMD ["node", "dist/main.js"]

# La web se compila con la API encendida: de ahí salen sus páginas ya hechas
FROM build AS build-web
ARG API_URL=http://127.0.0.1:4000
ARG SITE_URL
ENV API_URL=$API_URL SITE_URL=$SITE_URL NEXT_TELEMETRY_DISABLED=1
COPY apps/web apps/web
RUN npm run build -w @athenea/web

FROM base AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build-web /app/node_modules node_modules
COPY --from=build-web /app/packages packages
COPY --from=build-web /app/apps/web apps/web
COPY deploy/salud.sh /salud.sh
RUN mkdir -p /paginas && chown node /paginas
WORKDIR /app/apps/web
USER node
ARG COMMIT
ENV COMMIT=$COMMIT
CMD ["node", "/app/node_modules/next/dist/bin/next", "start", "-p", "3100", "--keepAliveTimeout", "75000"]
