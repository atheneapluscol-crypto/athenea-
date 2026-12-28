#!/bin/sh
# Lo que nginx necesita para atender directo a internet, según HTTPS_NAMES (dominios separados por espacio). Vacío: solo http, para probar.
# El certificado lo pide y lo renueva él mismo en Let's Encrypt; queda en un volumen, para no pedirlo en cada arranque.
set -eu
: > /tmp/entrada-http.conf; : > /tmp/entrada-server.conf
[ -n "${HTTPS_NAMES:-}" ] || exit 0
case "$HTTPS_NAMES" in *[!a-z0-9.\ -]*) echo 'HTTPS_NAMES: solo dominios en minúscula, separados por espacio' >&2; exit 1;; esac
cat > /tmp/entrada-http.conf <<CONF
acme_issuer letsencrypt { uri https://acme-v02.api.letsencrypt.org/directory; state_path /certificados; accept_terms_of_service; }
acme_shared_zone zone=certificados:1m;
map \$host \$known { default 0; 127.0.0.1 interno; $(for name in $HTTPS_NAMES; do printf '%s 1; ' "$name"; done)}
map "\$known\$visit_proto" \$insecure { default 0; 1http 1; }
CONF
cat > /tmp/entrada-server.conf <<CONF
listen 443 ssl;
http2 on;
acme_certificate letsencrypt $HTTPS_NAMES;
ssl_certificate \$acme_certificate;
ssl_certificate_key \$acme_certificate_key;
ssl_certificate_cache max=4;
ssl_protocols TLSv1.2 TLSv1.3;
ssl_session_cache shared:tls:20m;
ssl_session_timeout 1d;
# Quien llega por la IP, o con otro nombre, no recibe nada: así un dominio que aún no se publica (el del panel) tampoco existe
if (\$known = 0) { return 444; }
if (\$insecure) { return 301 https://\$host\$request_uri; }
CONF
