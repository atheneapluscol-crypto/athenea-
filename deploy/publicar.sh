#!/bin/sh
# Pone en marcha lo que hay en /srv/athenea. Si la versión nueva no arranca bien, vuelve a la anterior.
set -eu
cd "$(dirname "$0")"
exec 9> /var/lock/athenea-publicar; flock 9
say() { echo "[$(date +%T)] $*"; }
door() { sha256sum nginx.conf paginas/* | sha256sum; }
version=$(git rev-parse --short HEAD)

for image in api web; do docker image inspect "athenea-$image" >/dev/null 2>&1 && docker tag "athenea-$image" "athenea-$image:anterior"; done
back() {
  trap - EXIT; say "FALLÓ $version: vuelve la versión anterior"
  for image in api web; do docker image inspect "athenea-$image:anterior" >/dev/null 2>&1 && docker tag "athenea-$image:anterior" "athenea-$image"; done
  # `--no-deps`: las migraciones no se devuelven. Por eso cada una debe servirle también a la versión de antes
  docker compose up -d --no-deps --wait api worker web1 web2 nginx || say 'Tampoco arrancó la anterior: hay que mirar'
  exit 1
}
trap back EXIT

say "Publicando $version"
docker compose build --quiet api
docker compose up -d --wait postgres redis
docker compose exec -T postgres pg_dump -U athenea -Fc athenea > respaldos/en-camino && mv respaldos/en-camino "respaldos/antes-de-$version.dump"
docker compose run --rm --no-deps migrate >/dev/null
say 'Base al día'
docker compose up -d --no-deps --wait api worker
say 'API nueva'
# La web se compila preguntándole a la API nueva; mientras tanto atiende la anterior
docker compose build --quiet web1
for copy in web1 web2; do docker compose up -d --no-deps --wait "$copy"; done
say 'Web nueva'
docker compose up -d --wait
# nginx lee su configuración al arrancar. Primero se revisa: con un error, sigue la que estaba
if [ "$(door)" != "$(cat .puerta 2>/dev/null)" ]; then
  docker compose run --rm --no-deps nginx nginx -t -q
  docker compose up -d --no-deps --wait --force-recreate nginx; door > .puerta
fi
code=$(curl -s -m 10 -o /dev/null -w '%{http_code}' -H "Host: $(sed -n 's#^SITE_URL=.*//##p' .env)" "http://127.0.0.1:$(sed -n 's/^HTTP_PORT=//p' .env)/catalogo")
[ "$code" = 200 ] || { say "El catálogo respondió $code"; exit 1; }
trap - EXIT
docker image prune -f >/dev/null
say "Listo: $version"
