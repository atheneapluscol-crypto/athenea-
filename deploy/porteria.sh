#!/bin/sh
# Lo único que puede hacer la llave de GitHub en el servidor: enviar el proyecto y publicarlo. Ni una consola ni otro comando.
# En ~/.ssh/authorized_keys:  restrict,command="sh /srv/athenea/deploy/porteria.sh" ssh-ed25519 … github
case "${SSH_ORIGINAL_COMMAND:-}" in
  "git-receive-pack '/srv/athenea'") exec git-receive-pack /srv/athenea;;
  publicar) exec sh /srv/athenea/deploy/publicar.sh;;
  *) echo 'Esta llave solo sirve para publicar' >&2; exit 1;;
esac
