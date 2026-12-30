#!/bin/sh
# Cambia la dirección de la página y la del panel en un servidor ya montado: las claves, las fotos guardadas y la web compilada.
#   sh direccion.sh https://atheneaplus.com https://panel.ejemplo.com      (los nombres de HTTPS_NAMES se cambian a mano en .env)
set -eu
cd "$(dirname "$0")"
new=${1:?Falta la dirección de la página}; panel=${2:?Falta la del panel}; old=$(sed -n 's/^SITE_URL=//p' .env)
case "$new $panel " in *[!a-z0-9:/.\ -]*|*'/ '*) echo 'Las direcciones van en minúscula y sin barra final'; exit 1;; esac
# El mismo turno de `publicar.sh`: las dos cosas apagan y encienden lo mismo
exec 9> /var/lock/athenea-publicar; flock 9
echo "$old -> $new"
docker compose exec -T postgres pg_dump -U athenea -Fc athenea > "respaldos/antes-de-la-direccion-$(date +%F-%H%M%S).dump"
# Que nadie escriba la dirección anterior mientras se cambia. La página sigue: nginx entrega lo que tiene guardado
trap 'docker compose up -d --wait' EXIT # y si algo falla, vuelve a encender como estaba
docker compose stop api1 api2 worker
# Las fotos propias se guardan con la dirección completa. Se busca en todas las columnas de texto: así no se olvida ninguna
[ "$old" = "$new" ] || docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U athenea -d athenea <<SQL
DO \$\$ DECLARE c record; BEGIN
  FOR c IN SELECT k.table_name t, k.column_name n, format_type(a.atttypid, a.atttypmod) kind FROM information_schema.columns k
    JOIN pg_attribute a ON a.attrelid = format('public.%I', k.table_name)::regclass AND a.attname = k.column_name
    JOIN information_schema.tables x ON x.table_schema = 'public' AND x.table_name = k.table_name AND x.table_type = 'BASE TABLE'
    WHERE k.table_schema = 'public' AND k.is_generated = 'NEVER' AND k.data_type IN ('text', 'character varying', 'json', 'jsonb', 'ARRAY')
  LOOP EXECUTE format('UPDATE public.%I SET %I = replace(%I::text, %L, %L)::%s WHERE strpos(%I::text, %L) > 0', c.t, c.n, c.n, '$old/media/', '$new/media/', c.kind, c.n, '$old/media/'); END LOOP;
END \$\$;
SQL
# Después de la base: si aquella falla, al repetir se sabe cuál era la anterior
sed -i -e "s|^SITE_URL=.*|SITE_URL=$new|" -e "s|^PANEL_URL=.*|PANEL_URL=$panel|" .env
# Antes de encender: ahí también quedan anotadas las tareas que se repiten
docker compose exec -T redis redis-cli flushdb >/dev/null
docker compose up -d --wait api1 api2 worker
docker compose build web1
docker compose up -d --wait
# nginx guarda páginas ya armadas con la dirección anterior
docker compose exec -T nginx sh -c 'rm -rf /var/cache/nginx/paginas/*' && docker compose restart nginx
