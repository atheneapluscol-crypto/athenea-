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
# Lo que cuenta es lo que ve la gente: se pregunta por internet, en la dirección pública, qué cambio está atendiendo
for n in 1 2 3 4 5 6; do
  seen=$(curl -sS -m 15 -D - -o /dev/null "$PAGINA/version" 2>/dev/null | tr -d '\r' | sed -n 's/^x-commit: //Ip' || true)
  [ "$seen" != "$GITHUB_SHA" ] || { echo "## En línea: $PAGINA atiende con ${GITHUB_SHA%"${GITHUB_SHA#???????}"}" | tee -a "$GITHUB_STEP_SUMMARY"; exit 0; }
  sleep 5
done
echo "::error::$PAGINA no está atendiendo con este cambio, sino con '${seen:-ninguno que se sepa}'"; exit 1
