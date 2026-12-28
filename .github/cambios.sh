#!/bin/sh
# Dice si el cambio toca algo de lo que corre en el servidor: produccion=si|no. Ante la duda, sí.
# Una propuesta se compara con su base. En `main`, con lo último que salió bien: si una publicación falló, la siguiente la incluye.
set -eu
[ "${A_MANO:-}" = true ] && { echo produccion=si; exit; }
[ -n "${BASE:-}" ] || BASE=$(gh run list --workflow publicar.yml --branch main --status success --limit 1 --json headSha --jq '.[0].headSha // empty' || true)
if [ -z "$BASE" ] || ! files=$(git diff --name-only "$BASE" HEAD); then echo 'Sin con qué comparar: se revisa todo' >&2; echo produccion=si; exit; fi
echo "Cambió desde $BASE:" >&2; echo "$files" >&2
if echo "$files" | grep -vE '(^$|\.md$|^\.claude/|^skills-lock\.json$|^\.gitignore$|^\.github/dependabot\.yml$)' >&2; then echo produccion=si; else echo produccion=no; fi
