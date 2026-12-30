#!/bin/sh
# Pone en marcha esta versión: la primera vez y todas las demás. Si no arranca bien, vuelve a la anterior.
# `e2e/montar.sh` arma con esto mismo el proyecto completo, para probarlo.
set -eu
cd "$(dirname "$0")"
# Los respaldos traen los datos de la gente: solo los lee el administrador del servidor
mkdir -p respaldos; chmod 700 respaldos
exec 9> /var/lock/athenea-publicar; flock 9
say() { echo "[$(date +%T)] $*"; }
# De a una. nginx tarda hasta 5 s en saber dónde quedó la copia nueva: hasta entonces no se toca la otra
swap() { for copy in "$@"; do docker compose up -d --no-deps --wait "$copy"; sleep 6; done; }
# Lo más visitado del día, ya hecho por una copia de la web nueva a la que no le llega nadie: quien entre durante el cambio no espera
warm() {
  { printf '/\n/catalogo\n'; docker compose logs --no-log-prefix --since 24h nginx 2>/dev/null | awk '$2 == 200 && $3 == "GET" && $4 ~ "^/(producto|categoria|catalogo|capacitaciones)/" { n[$4]++ } END { for (u in n) print n[u], u }' | sort -rn | head -4000 | cut -d' ' -f2; } > "$tmp/visitado"
  copy=$(docker compose run -d --rm --no-deps web1) || return 0
  docker update --cpu-shares 1024 "$copy" >/dev/null
  say "Web nueva: $(docker exec -i "$copy" node calentar.mjs < "$tmp/visitado")"
  docker stop "$copy" >/dev/null
}
version=$(git rev-parse --short HEAD) tmp=$(mktemp -d)
# Va dentro de cada imagen: así se sabe de qué cambio es lo que está andando, también si se vuelve a la anterior
COMMIT=$(git rev-parse HEAD); export COMMIT
before=$(docker compose exec -T web1 printenv COMMIT 2>/dev/null || true)
reload() { docker compose exec -T nginx sh /etc/nginx/athenea/entrada.sh && docker compose exec -T nginx nginx -s reload -c /etc/nginx/athenea/nginx.conf; }

for image in api web; do docker image inspect "athenea-$image" >/dev/null 2>&1 && docker tag "athenea-$image" "athenea-$image:anterior"; done
back() {
  trap 'rm -rf "$tmp"' EXIT; say "FALLÓ $version: vuelve la versión anterior"
  # También los archivos: de ahí leen su configuración nginx y Docker. `--keep` no borra lo que alguien tenga sin guardar
  [ -z "$before" ] || git reset -q --keep "$before" || say 'Los archivos quedaron en la versión nueva'
  for image in api web; do docker image inspect "athenea-$image:anterior" >/dev/null 2>&1 && docker tag "athenea-$image:anterior" "athenea-$image"; done
  # `--no-deps`: las migraciones no se devuelven. Por eso cada una debe servirle también a la versión de antes
  for s in postgres redis api1 api2 worker web1 web2 web3; do
    docker compose up -d --no-deps --wait "$s" || say "Tampoco arrancó $s con la versión anterior: hay que mirar"
    case $s in api?|web?) sleep 6;; esac # la misma pausa que al publicar
  done
  [ -z "$before" ] || reload || say 'nginx sigue con la configuración nueva: hay que mirar'
  exit 1
}
trap back EXIT

say "Publicando $version"
docker compose build --quiet api1
docker compose up -d --wait postgres redis
# En dos pasos: unidos con `&&`, un respaldo que falla no detendría lo que sigue, que es cambiar la base
docker compose exec -T postgres pg_dump -U athenea -Fc athenea > respaldos/en-camino
mv respaldos/en-camino "respaldos/antes-de-$version.dump"
# Quedan los últimos 30, y todos los de menos de dos meses: los de cada día van aparte
ls -t respaldos/antes-de-*.dump | tail -n +31 | xargs -r -I {} find {} -mtime +60 -delete
docker compose run --rm --no-deps migrate > "$tmp/migrar" 2>&1 || { cat "$tmp/migrar"; exit 1; }
say 'Base al día'
swap api1 api2 worker
say 'API nueva'
# La web se compila preguntándole a la API nueva; mientras tanto atiende la anterior
docker compose build --quiet web1
warm || true
swap web1 web2 web3
say 'Web cambiada'
# Un error en la configuración de nginx se sabe aquí, en una copia aparte, antes de tocar la que atiende
docker compose run --rm -T --no-deps nginx sh -c 'sh /etc/nginx/athenea/entrada.sh && nginx -t -q -c /etc/nginx/athenea/nginx.conf'
docker compose up -d --wait --remove-orphans
reload
host=$(sed -n 's#^SITE_URL=.*//##p' .env); set -- -H "Host: $host" "http://127.0.0.1:$(sed -n 's/^HTTP_PORT=//p' .env)/catalogo"
# Con dominio, por https y revisando el certificado, igual que un navegador
[ -z "$(sed -n 's/^HTTPS_NAMES=//p' .env)" ] || set -- --resolve "$host:443:127.0.0.1" "https://$host/catalogo"
code=$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$@") || true
[ "$code" = 200 ] || { say "El catálogo respondió $code"; exit 1; }
# Todas las copias, sin excepción, tienen que ser de este cambio
for s in api1 api2 worker web1 web2 web3; do
  runs=$(docker compose exec -T "$s" printenv COMMIT || true); [ "$runs" = "$COMMIT" ] || { say "$s sigue en ${runs:-otra versión}"; exit 1; }
done
trap 'rm -rf "$tmp"' EXIT
# Limpiar no puede dar por fallida una versión que ya está en línea
docker image prune -f >/dev/null || true
# Lo que Docker guarda para compilar más rápido crece con cada versión: con tope, o un día llena el disco
docker builder prune -f --max-used-space 6gb >/dev/null 2>&1 || true
say "$(sh velocidad.sh || true)"
say "Listo: $version"
