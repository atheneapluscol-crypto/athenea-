#!/bin/sh
# Sube la copia provisional a Vercel: primero la API, porque la web la consulta al compilarse.
#   sh deploy/vista-previa.sh        las dos      sh deploy/vista-previa.sh web        solo una
set -eu
cd "$(dirname "$0")/.."
export VERCEL_ORG_ID=team_fLV3n4NRZk7RiFjv3L5XnLAg
subir() { echo "Subiendo $1…"; VERCEL_PROJECT_ID="$2" vercel deploy --prod --yes </dev/null; }
case "${1:-todo}" in todo|api) subir api prj_ANA3KtVnwgZUToKfNLK2kMvKfi52;; esac
case "${1:-todo}" in todo|web) subir web prj_gXbMckbAliCbKOOLnPFN7Lzf6RAC;; esac
