#!/bin/sh
# Pone en marcha esta versión: la primera vez y todas las demás. Si no arranca bien, vuelve a la anterior.
# GitHub monta con esto mismo el proyecto completo para probarlo antes de tocar producción.
set -eu
cd "$(dirname "$0")"
mkdir -p respaldos
exec 9> /var/lock/athenea-publicar; flock 9
say() { echo "[$(date +%T)] $*"; }
# De a una. nginx tarda hasta 5 s en saber dónde quedó la copia nueva: hasta entonces no se toca la otra
swap() { for copy in "$@"; do docker compose up -d --no-deps --wait "$copy"; sleep 6; done; }
version=$(git rev-parse --short HEAD)

for image in api web; do docker image inspect "athenea-$image" >/dev/null 2>&1 && docker tag "athenea-$image" "athenea-$image:anterior"; done
back() {
  trap - EXIT; say "FALLÓ $version: vuelve la versión anterior"
  for image in api web; do docker image inspect "athenea-$image:anterior" >/dev/null 2>&1 && docker tag "athenea-$image:anterior" "athenea-$image"; done
  # `--no-deps`: las migraciones no se devuelven. Por eso cada una debe servirle también a la versión de antes
  for s in api1 api2 worker web1 web2; do docker compose up -d --no-deps --wait $s; done || say 'Tampoco arrancó la anterior: hay que mirar'
  exit 1
}
trap back EXIT

say "Publicando $version"
docker compose build --quiet api1
docker compose up -d --wait postgres redis
docker compose exec -T postgres pg_dump -U athenea -Fc athenea > respaldos/en-camino && mv respaldos/en-camino "respaldos/antes-de-$version.dump"
docker compose run --rm --no-deps migrate > /tmp/migrate.txt 2>&1 || { cat /tmp/migrate.txt; exit 1; }
say 'Base al día'
swap api1 api2 worker
say 'API nueva'
# La web se compila preguntándole a la API nueva; mientras tanto atiende la anterior
docker compose build --quiet web1
swap web1 web2
say 'Web nueva'
docker compose up -d --wait --remove-orphans
# Con un error en su configuración, `-t` lo dice y sigue atendiendo con la que tenía
docker compose exec -T nginx nginx -t -q -c /etc/nginx/athenea/nginx.conf
docker compose exec -T nginx nginx -s reload -c /etc/nginx/athenea/nginx.conf
code=$(curl -s -m 10 -o /dev/null -w '%{http_code}' -H "Host: $(sed -n 's#^SITE_URL=.*//##p' .env)" "http://127.0.0.1:$(sed -n 's/^HTTP_PORT=//p' .env)/catalogo")
[ "$code" = 200 ] || { say "El catálogo respondió $code"; exit 1; }
trap - EXIT
docker image prune -f >/dev/null
say "Listo: $version"
