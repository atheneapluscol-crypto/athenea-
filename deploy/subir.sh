#!/bin/sh
# El único camino a producción: `npm run publicar`. Prueba aquí, guarda en GitHub, publica en el servidor y comprueba
# por internet que la página ya atiende con este cambio. Si algo falla, se detiene y lo dice; producción sigue como estaba.
# Con `--solo-probar` no sale nada de este equipo. Con `--revisado` publica aunque CodeRabbit haya señalado algo grave o no haya
# podido revisar: es para después de leerlo (`npm run revisar`) y decidir.
set -eu
cd "$(dirname "$0")/.."
PAGE=${PAGINA:-https://atheneaplus.com} start=$(date +%s)
say() { echo "[$(($(date +%s) - start)) s] $*"; }
stop() { say "NO SE PUBLICÓ: $*"; exit 1; }
hub() { git -c credential.helper= -c credential.helper='!gh auth git-credential' "$@"; }
live() { curl -sS -m 10 -D - -o /dev/null "$PAGE/version" 2>/dev/null | tr -d '\r' | sed -n 's/^x-commit: //Ip'; }

[ "$(git branch --show-current)" = main ] || stop 'solo se publica desde main'
[ -z "$(git status --porcelain)" ] || stop 'hay cambios sin guardar en git'
commit=$(git rev-parse HEAD) server=$(git remote get-url servidor)
hub fetch -q origin main
git merge-base --is-ancestor origin/main HEAD || stop 'en GitHub hay cambios que aquí no están: tráelos primero (git pull)'

say "Probando $(git log -1 --format='%h %s')"
# Si algo falla y se detiene, lo que siga probándose detrás también: la próxima vez usa la misma base. CodeRabbit termina y queda guardado
logs=$(mktemp -d) web='' deps=''; trap 'for job in $web $deps; do pkill -TERM -P "$job" 2>/dev/null || true; kill "$job" 2>/dev/null || true; done; rm -rf "$logs"' EXIT
check() { name=$1; shift; if "$@" > "$logs/$name" 2>&1; then say "  bien: $name"; else tail -40 "$logs/$name"; say "  MAL: $name"; return 1; fi; }
# CodeRabbit se toma unos minutos: lee mientras lo demás se prueba
[ "${1:-}" = --solo-probar ] || { (check revisión sh deploy/revisar.sh) & review=$!; }
npm run -s infra:up > /dev/null 2>&1 || stop 'no arrancaron la base y Redis de prueba'
check compilar npx turbo run build --filter=@athenea/api || stop 'no compila'
check tipos npm run typecheck || stop 'hay errores de tipos'
check descuidos npm run lint || stop 'hay algo que corregir en el código: `npm run lint`'
(check web npm test -w @athenea/web) & web=$!
(check dependencias npm audit --omit=dev --audit-level=critical) & deps=$!
check api npm test -w @athenea/api || stop 'falló la API'
wait $web || stop 'falló la web'
wait $deps || stop 'una dependencia tiene un hueco crítico conocido'

[ "${1:-}" != --solo-probar ] || { say 'Todo bien. No se publicó nada'; exit 0; }
wait $review || [ "${1:-}" = --revisado ] || stop 'CodeRabbit vio algo grave o no pudo revisar. Se lee con `npm run revisar`; con eso decidido, `npm run publicar -- --revisado`'
# Sale lo que se probó, y nada más: ni lo que se haya guardado mientras tanto, ni encima de otra publicación a medias
[ "$(git rev-parse HEAD)" = "$commit" ] && [ -z "$(git status --porcelain)" ] || stop 'el código cambió mientras se probaba'
ssh "${server%%:*}" 'flock -n /var/lock/athenea-publicar true' || stop 'el servidor no contesta, o está publicando otra versión'
say 'Guardando en GitHub'; hub push -q origin "$commit:refs/heads/main"
say 'Enviando al servidor'; git push -q servidor "$commit:refs/heads/main"
# Sigue sola aunque se corte la conexión: una publicación nunca queda a medias. Aquí solo se mira cómo va
code=0
ssh -o ServerAliveInterval=20 "${server%%:*}" "log=/var/log/athenea-publicar.log; : > \$log; rm -f \$log.fin
  setsid sh -c 'sh ${server#*:}/deploy/publicar.sh > \$1 2>&1; echo \$? > \$1.fin' - \$log < /dev/null > /dev/null 2>&1 &
  tail -n +1 -f --pid=\$! \$log; exit \$(cat \$log.fin 2>/dev/null || echo 1)" || code=$?
[ $code = 0 ] || [ $code = 255 ] || stop 'la versión nueva no arrancó y el servidor volvió a la anterior'
[ $code = 0 ] || say 'Se cortó la conexión: la publicación sigue allá, espero a verla'

# Lo que cuenta es lo que ve la gente
n=0; until [ "$(live || true)" = "$commit" ]; do n=$((n + 1)); [ $n -lt 60 ] || stop "$PAGE no atiende con este cambio, sino con $(live || true)"; sleep 5; done
say "EN LÍNEA: $PAGE atiende con $(git rev-parse --short HEAD). GitHub, servidor y este equipo tienen lo mismo"
