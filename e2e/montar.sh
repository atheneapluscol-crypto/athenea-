#!/bin/sh
# Arma el proyecto completo en este equipo, con datos de prueba, para `npm test` en esta carpeta. Nunca en el servidor de verdad.
set -eu
cd "$(dirname "$0")/../deploy"
[ ! -e .env ] || { echo 'Aquí ya hay un proyecto montado (deploy/.env)'; exit 1; }
sed -e 's|^SITE_URL=.*|SITE_URL=http://localhost:4800|' -e 's|^PANEL_URL=.*|PANEL_URL=http://panel.localhost:4800|' -e 's|^HTTP_PORT=.*|HTTP_PORT=4800|' \
  -e 's|^HTTPS_PORT=.*|HTTPS_PORT=4843|' -e 's|^HTTPS_NAMES=.*|HTTPS_NAMES=|' -e 's|^WEB_ADDRESS=.*|WEB_ADDRESS=127.0.0.1|' \
  -e 's|^COMPOSE_PROFILES=.*|COMPOSE_PROFILES=|' -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 16)|" -e "s|^WEB_SERVER_KEY=.*|WEB_SERVER_KEY=$(openssl rand -hex 16)|" .env.example > .env
sh publicar.sh
docker compose run --rm --no-deps -e SEED_ADMIN_EMAIL=dueno@athenea.test -e SEED_ADMIN_PASSWORD=clave-de-prueba-e2e worker node dist/seed.js
# Lo que se agregó por fuera del panel no avisó a nadie
docker compose exec -T redis redis-cli flushdb >/dev/null
docker compose restart api1 api2 web1 web2 web3 >/dev/null 2>&1; docker compose up -d --wait >/dev/null 2>&1
