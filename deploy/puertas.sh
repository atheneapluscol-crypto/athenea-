#!/bin/sh
# Revisa desde afuera que la página y el panel sigan separados. Solo mira: no entra ni cambia nada.
#   sh deploy/puertas.sh https://atheneaplus.com https://panel.ejemplo.com
site=${1:?Falta la dirección de la página}; panel=${2:?Falta la del panel}; bad=0
ask() { curl -s -m 20 -o /dev/null -w '%{http_code} %{redirect_url}' --path-as-is "$@"; }
check() { case "$3" in $2) echo "bien  $1";; *) echo "MAL   $1: respondió $3"; bad=1;; esac; }

check 'la página abre' '200*' "$(ask "$site/")"
check 'con www llega a la misma' "301 $site/catalogo?a=1" "$(ask "${site%%//*}//www.${site#*//}/catalogo?a=1")"
check 'su catálogo responde' '200*' "$(ask "$site/api/site")"
# Con todas las formas de escribirlo que alguna pieza del camino podría entender distinto
for path in /panel /panel/ /panel/entrar /panel.rsc /Panel /%70anel //panel /x/../panel /api/auth/me /API/auth/me /api/Admin/dashboard /api//admin/dashboard /api/%61dmin/dashboard /api%2Fadmin/dashboard /api/admin/dashboard /api/x/../admin/dashboard /api/admin/live; do
  check "la página no tiene $path" '404*' "$(ask "$site$path")"
done
check 'en la página no se puede iniciar sesión' '404*' "$(ask -X POST -H 'content-type: application/json' -d '{}' "$site/API/auth/login")"
check 'ni diciendo venir del panel' '404*' "$(ask -H "X-Forwarded-Host: ${panel#*://}" "$site/api/auth/me")"

first=$(ask "$panel/panel/entrar")
check 'el panel abre' '200*' "$first"
check 'su raíz lleva al panel' "302 $panel/panel" "$(ask "$panel/")"
check 'sin sesión no entrega nada' '401*' "$(ask "$panel/api/admin/dashboard")"
check 'sin sesión no se ve quién está' '401*' "$(ask --http1.1 -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: cHJ1ZWJhcHJ1ZWJhMTIzNA==' -H "Origin: $panel" "$panel/api/admin/live")"
check 'lo que es de la página se abre en la página' "302 $site/catalogo?a=1" "$(ask "$panel/catalogo?a=1")"
check 'ni sus consultas se reciben por el panel' "302 $site/api/orders" "$(ask -X POST -H 'content-type: application/json' -d '{}' "$panel/api/orders")"
host=${site#*://}
case "$site" in https:*)
  names=$(openssl s_client -connect "$host:443" -servername "$host" < /dev/null 2>/dev/null | openssl x509 -noout -ext subjectAltName)
  case "$names" in *"${panel#*://}"*) names=ambos;; *"$host"*) names=aparte;; esac
  check 'el certificado de la página no nombra al panel' 'aparte' "$names";;
esac
exit $bad
