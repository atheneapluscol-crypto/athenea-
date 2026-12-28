#!/bin/sh
# Cuánto tarda este servidor en entregar cada vista, sin contar el camino hasta quien visita: todas las del mapa del sitio
# que no son fichas, los otros órdenes del catálogo, una muestra de fichas y búsquedas, y los archivos que pide el catálogo.
# Avisa de las lentas; no cambia ni detiene nada. Lo corre `publicar.sh` al terminar, y sirve solo: sh deploy/velocidad.sh
cd "$(dirname "$0")" || exit
SLOW_MS=${1:-150}
site=$(sed -n 's/^SITE_URL=//p' .env); host=${site#*//}
get() { curl -s -m 10 --resolve "${host%:*}:443:127.0.0.1" "$@"; }
in_map() { get "$site/sitemap/$1.xml" | grep -o '<loc>[^<]*' | sed 's#<loc>https*://[^/]*##; s#^$#/#'; }
{
  in_map general; in_map productos-0 | awk 'NR % 80 == 1' | head -12
  for order in menor-precio mayor-precio nuevos nombre; do echo "/catalogo/$order/1"; done
  printf '%s\n' '/buscar?q=netflix' '/buscar?q=tv' '/buscar?q=nada+parecido' /icon.png /brand/wordmark.svg
  get "$site/catalogo" | grep -oE '/(_next/static|media/img)/[^" ,]*\.(js|css|woff2|avif|webp)' | sort -u | head -25
} | sort -u > /tmp/vistas.txt
round() { sed "s#.*#url = \"$site&\"\noutput = /dev/null#" /tmp/vistas.txt | get --compressed -K - -w '%{time_total} %{response_code} %{url_effective}\n' | awk -v s="$site" '{ sub(s, "", $3); printf "%d %s %s\n", $1 * 1000 + 0.5, $2, $3 }' | sort -n; }
# La segunda vuelta, cuando nginx ya soltó lo de la primera: lo que tarda la web, no lo que él guarda un segundo
round > /tmp/vuelta-1.txt; sleep 2; round > /tmp/vuelta-2.txt
sum() { awk '{ t[NR] = $1; u = $3 } END { printf "la mitad en %d ms, la peor %d ms (%s)", t[int((NR + 1) / 2)], t[NR], u }' "$1"; }
echo "Velocidad de $(wc -l < /tmp/vuelta-2.txt) direcciones. Primera vez: $(sum /tmp/vuelta-1.txt). Después: $(sum /tmp/vuelta-2.txt)"
awk -v max="$SLOW_MS" '$2 != 200 { print "  OJO: respondió " $2 " " $3 } $1 > max { print "  OJO, LENTA: " $1 " ms " $3 }' /tmp/vuelta-2.txt
