#!/bin/sh
# Lo que nginx necesita saber de los dominios. HTTPS_NAMES: los que se atienden, separados por espacio. Vacío: solo http, para probar.
# El panel (PANEL_URL) solo existe si su dominio está ahí. Tiene su propio certificado, para que el de la página no lo nombre.
# Los certificados los pide y los renueva nginx mismo en Let's Encrypt; quedan en un volumen, para no pedirlos en cada arranque.
set -eu
panel=${PANEL_URL#*://} site=; panel=${panel%%:*}
case "${HTTPS_NAMES:-} $panel" in *[!a-z0-9.\ -]*) echo 'HTTPS_NAMES y PANEL_URL: solo dominios en minúscula, separados por espacio' >&2; exit 1;; esac
: > /tmp/entrada-http.conf; : > /tmp/entrada-sitio.conf; : > /tmp/entrada-panel.conf
door() { cat > /tmp/entrada-panel.conf; cat >> /tmp/entrada-panel.conf <<CONF
  location / { return 302 $SITE_URL\$request_uri; }
  include /etc/nginx/athenea/panel.conf;
}
CONF
}
[ -n "${HTTPS_NAMES:-}" ] || { printf 'server {\n  listen 80;\n  server_name %s;\n' "$panel" | door; exit 0; }
tls() { cat <<CONF
http2 on;
acme_certificate letsencrypt $*;
ssl_certificate \$acme_certificate;
ssl_certificate_key \$acme_certificate_key;
CONF
}
for name in $HTTPS_NAMES; do [ "$name" = "$panel" ] || site="$site$name "; done
cat > /tmp/entrada-http.conf <<CONF
acme_issuer letsencrypt { uri https://acme-v02.api.letsencrypt.org/directory; state_path /certificados; accept_terms_of_service; }
acme_shared_zone zone=certificados:1m;
ssl_certificate_cache max=4;
ssl_protocols TLSv1.2 TLSv1.3;
ssl_session_cache shared:tls:20m;
ssl_session_timeout 1d;
map \$host \$known { default 0; 127.0.0.1 interno; $(printf '%s 1; ' $site)}
map "\$known\$scheme" \$insecure { default 0; 1http 1; }
CONF
# Quien llega por la IP, o con otro nombre, no recibe nada: así un dominio que aún no se publica (el del panel) tampoco existe
# `default_server`: sin él, a quien llega con otro nombre lo atendería la puerta del panel
{ echo 'listen 443 ssl default_server;'; tls $site; echo 'if ($known = 0) { return 444; }'; echo 'if ($insecure) { return 301 https://$host$request_uri; }'; } > /tmp/entrada-sitio.conf
case " $HTTPS_NAMES " in *" $panel "*)
  { echo 'server {'; echo 'listen 80; listen 443 ssl;'; echo "server_name $panel;"; tls "$panel"; echo 'if ($scheme = http) { return 301 https://$host$request_uri; }'; } | door;; esac
