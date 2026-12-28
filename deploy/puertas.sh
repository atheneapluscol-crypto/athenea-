#!/bin/sh
# Revisa desde afuera que la página y el panel sigan separados. Solo mira: no entra ni cambia nada.
#   sh deploy/puertas.sh https://atheneaplusdistribuidores.com https://panel.atheneaplusdistribuidores.com
site=${1:?Falta la dirección de la página}; panel=${2:?Falta la del panel}; bad=0
ask() { curl -s -m 20 -o /dev/null -w '%{http_code} %{redirect_url}' --path-as-is "$@"; }
check() { case "$3" in $2) echo "bien  $1";; *) echo "MAL   $1: respondió $3"; bad=1;; esac; }

check 'la página abre' '200*' "$(ask "$site/")"
check 'con www llega a la misma' "301 $site/catalogo?a=1" "$(ask "${site%%//*}//www.${site#*//}/catalogo?a=1")"
check 'su catálogo responde' '200*' "$(ask "$site/api/site")"
# Con todas las formas de escribirlo que alguna pieza del camino podría entender distinto
for path in /panel /panel/ /panel/entrar /panel.rsc /Panel /%70anel //panel /x/../panel /api/auth/me /API/auth/me /api/Admin/dashboard /api//admin/dashboard /api/%61dmin/dashboard /api%2Fadmin/dashboard /api/admin/dashboard /api/x/../admin/dashboard; do
  check "la página no tiene $path" '404*' "$(ask "$site$path")"
done
check 'en la página no se puede iniciar sesión' '404*' "$(ask -X POST -H 'content-type: application/json' -d '{}' "$site/API/auth/login")"
check 'ni diciendo venir del panel' '404*' "$(ask -H "X-Forwarded-Host: ${panel#*://}" "$site/api/auth/me")"

first=$(ask "$panel/panel/entrar")
case "$first" in
  *cloudflareaccess.com*)
    echo 'bien  el panel pide el código del correo antes de mostrar nada'
    for path in / /api/auth/me /api/admin/dashboard /_next/x /version; do check "también en $path" '*cloudflareaccess.com*' "$(ask "$panel$path")"; done;;
  *)
    echo 'OJO   el panel no pide el código del correo: falta Cloudflare Access (normal solo en una prueba local)'
    check 'el panel abre' '200*' "$first"
    check 'su raíz lleva al panel' "302 $panel/panel" "$(ask "$panel/")"
    check 'sin sesión no entrega nada' '401*' "$(ask "$panel/api/admin/dashboard")"
    check 'lo que es de la página se abre en la página' "302 $site/catalogo?a=1" "$(ask "$panel/catalogo?a=1")";;
esac
exit $bad
