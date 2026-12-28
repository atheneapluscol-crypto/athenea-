#!/bin/sh
# Lo único que puede hacer la llave de GitHub en el servidor: enviar el proyecto y publicarlo. Ni una consola ni otro comando.
# En ~/.ssh/authorized_keys:  restrict,command="sh /srv/athenea/deploy/porteria.sh" ssh-ed25519 … github
case "${SSH_ORIGINAL_COMMAND:-}" in
  "git-receive-pack '/srv/athenea'") exec git-receive-pack /srv/athenea;;
  publicar)
    # Sigue sola aunque se corte la conexión: una publicación nunca queda a medias. Aquí solo se mira cómo va
    log=/var/log/athenea-publicar.log; : > "$log"; rm -f "$log.fin"
    setsid sh -c 'sh /srv/athenea/deploy/publicar.sh > "$1" 2>&1; echo $? > "$1.fin"' - "$log" < /dev/null > /dev/null 2>&1 &
    tail -n +1 -f --pid=$! "$log"
    exit "$(cat "$log.fin" 2>/dev/null || echo 1)";;
  *) echo 'Esta llave solo sirve para publicar' >&2; exit 1;;
esac
