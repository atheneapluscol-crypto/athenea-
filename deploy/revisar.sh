#!/bin/sh
# `npm run revisar`: CodeRabbit lee los cambios que todavía no están en GitHub y dice qué ve, con `.coderabbit.yaml`.
# También lo hace `npm run publicar`, que se detiene si hay algo grave. Sale con 0 si no lo hay, 2 si lo hay y 1 si no pudo
# revisar todo. Lo mismo no se revisa dos veces: lo que dijo queda dentro de `.git` y se vuelve a mostrar.
set -eu
cd "$(dirname "$0")/.."
kept=$(git rev-parse --git-path coderabbit); mkdir -p "$kept"
# De a una: si ya hay otra andando, se espera y se usa lo que diga
exec 9> "$kept/turno"; flock 9
base=$(git rev-parse origin/main) commit=$(git rev-parse HEAD); said=$kept/$base-$commit.txt
[ -n "$(git diff --name-only "$base" "$commit")" ] || { echo 'No hay cambios guardados por revisar'; exit 0; }
command -v coderabbit > /dev/null || { echo 'Falta CodeRabbit en este equipo: ver "Revisión de cada cambio" en el README'; exit 1; }
if [ ! -f "$said" ]; then
  code=0; timeout 45m coderabbit review --committed --base-commit "$base" --gate major > "$said.a-medias" 2>&1 9>&- || code=$?
  # Si terminó pero dejó algo sin poder confirmar sale con 1: también se guarda, para leerlo y decidir sin gastar otra
  [ $code = 0 ] || [ $code = 2 ] || { [ $code = 1 ] && grep -q '^Review completed$' "$said.a-medias"; } || { cat "$said.a-medias"; exit 1; }
  [ "$(git rev-parse HEAD)" = "$commit" ] || { echo 'Se guardó otro cambio mientras revisaba: vuelve a pedirla'; exit 1; }
  # El veredicto va en la última línea del mismo archivo
  printf '\n%s\n' "$code" >> "$said.a-medias"; mv "$said.a-medias" "$said"
fi
sed '$d' "$said"; exit "$(tail -n 1 "$said")"
