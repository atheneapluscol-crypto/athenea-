#!/bin/sh
# `npm run revisar`: CodeRabbit lee los cambios que todavía no están en GitHub y dice qué ve, con `.coderabbit.yaml`.
# También lo hace `npm run publicar`, que se detiene si hay algo grave. Sale con 0 si no lo hay, 2 si lo hay y 1 si no pudo
# revisar. Cada cambio se revisa una vez: lo que dijo queda dentro de `.git` y se vuelve a mostrar.
set -eu
cd "$(dirname "$0")/.."
base=$(git rev-parse origin/main) commit=$(git rev-parse HEAD) kept=$(git rev-parse --git-path coderabbit)
[ -n "$(git diff --name-only "$base" "$commit")" ] || { echo 'No hay cambios guardados por revisar'; exit 0; }
command -v coderabbit > /dev/null || { echo 'Falta CodeRabbit en este equipo: ver "Revisión de cada cambio" en el README'; exit 1; }
mkdir -p "$kept"; said=$kept/$commit.txt
if [ ! -f "$said" ]; then
  code=0; coderabbit review --committed --base-commit "$base" --gate major > "$said.a-medias" 2>&1 || code=$?
  [ $code = 0 ] || [ $code = 2 ] || { cat "$said.a-medias"; exit 1; }
  echo "$code" > "$kept/$commit.salida"; mv "$said.a-medias" "$said"
fi
cat "$said"; exit "$(cat "$kept/$commit.salida")"
