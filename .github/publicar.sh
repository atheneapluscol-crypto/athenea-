#!/bin/sh
# Envía esta versión al servidor y la publica. A veces la red entre GitHub y el servidor no pasa desde un equipo y sí desde otro:
# si este no logra conectarse, lo dice (sin_red=si) y lo intenta otro. Con ULTIMO=si ya no hay otro: falla.
set -eu
umask 077; mkdir -p ~/.ssh
printf '%s\n' "$VPS_LLAVE" > ~/.ssh/llave; printf '%s\n' "$VPS_HUELLA" > ~/.ssh/known_hosts
export GIT_SSH_COMMAND="ssh -i $HOME/.ssh/llave -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o ServerAliveInterval=20 -o ConnectTimeout=20 -o ConnectionAttempts=3"
n=0
until timeout 15 bash -c "exec 3<>/dev/tcp/${VPS#*@}/22" 2>/dev/null; do
  n=$((n + 1)); echo "Sin conexión con el servidor, intento $n"
  if [ "$n" -ge "${INTENTOS:-6}" ]; then
    [ "${ULTIMO:-}" != si ] || { echo '::error::No hay conexión con el servidor desde GitHub. El cambio está probado y listo: vuelve a lanzar este trabajo'; exit 1; }
    echo '::warning::Este equipo no llega al servidor: publica otro'; echo sin_red=si >> "$GITHUB_OUTPUT"; exit 0
  fi
  sleep 10
done
git push "ssh://$VPS/srv/athenea" HEAD:refs/heads/main
$GIT_SSH_COMMAND "$VPS" publicar
