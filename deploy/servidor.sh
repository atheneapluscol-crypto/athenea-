#!/bin/sh
# Prepara un Ubuntu recién instalado para recibir el proyecto. Se puede repetir: lo que ya está, no lo toca.
#   ssh athenea 'cat > servidor.sh && sh servidor.sh' < deploy/servidor.sh
set -eu
export DEBIAN_FRONTEND=noninteractive
[ -s /root/.ssh/authorized_keys ] || { echo 'Primero agrega tu llave: después de esto no se entra con contraseña'; exit 1; }

apt-get update -q >/dev/null
apt-get -yq -o Dpkg::Options::=--force-confold upgrade >/dev/null
apt-get install -yq ufw unattended-upgrades git >/dev/null
{ docker compose version && docker buildx version; } >/dev/null 2>&1 || apt-get install -yq docker.io docker-compose-v2 docker-buildx >/dev/null

# Solo con llave
printf '%s\n' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no' 'PermitRootLogin prohibit-password' 'X11Forwarding no' > /etc/ssh/sshd_config.d/00-athenea.conf
sshd -t && systemctl reload ssh

# Aquí solo se abre SSH. La página (80 y 443) la abre Docker por su cuenta con WEB_ADDRESS: lo que se publica sin 127.0.0.1 se salta este cortafuegos
ufw default deny incoming >/dev/null; ufw default allow outgoing >/dev/null; ufw allow 22/tcp >/dev/null; ufw --force enable >/dev/null

# Los parches de seguridad se instalan solos. Si uno pide reiniciar, a las 4 a. m. de Colombia
printf '%s\n' 'APT::Periodic::Update-Package-Lists "1";' 'APT::Periodic::Unattended-Upgrade "1";' > /etc/apt/apt.conf.d/20auto-upgrades
printf '%s\n' 'Unattended-Upgrade::Automatic-Reboot "true";' 'Unattended-Upgrade::Automatic-Reboot-Time "09:00";' > /etc/apt/apt.conf.d/60athenea
timedatectl set-timezone Etc/UTC

# Memoria de reserva, para compilar sin que falte
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 4G /swapfile; chmod 600 /swapfile; mkswap -q /swapfile; swapon /swapfile
  grep -q /swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
# BBR: con quien está lejos o en una red de celular que pierde paquetes, las fotos no se frenan por cada pérdida
modprobe tcp_bbr; echo tcp_bbr > /etc/modules-load.d/bbr.conf
printf '%s\n' 'vm.swappiness=10' 'vm.overcommit_memory=1' 'net.core.somaxconn=4096' 'net.core.rmem_max=7500000' 'net.core.wmem_max=7500000' \
  'net.core.default_qdisc=fq' 'net.ipv4.tcp_congestion_control=bbr' 'net.ipv4.tcp_slow_start_after_idle=0' > /etc/sysctl.d/60-athenea.conf
sysctl -q --system >/dev/null

# Lo primero que se le manda a cada visitante: hasta 40 paquetes y no 10. Ahí cabe la página entera, y quien está lejos se
# ahorra un viaje. La red es de cada contenedor: se pone cada vez que nginx enciende
cat > /usr/local/sbin/athenea-red <<'E'
#!/bin/sh
nginx=athenea-prod-nginx-1
ajustar() { pid=$(docker inspect -f '{{.State.Pid}}' $nginx) && nsenter -t "$pid" -n sh -c 'ip route change $(ip route show default | sed "s/ initcwnd.*//") initcwnd 40'; }
ajustar
docker events --filter container=$nginx --filter event=start --format . | while read -r _; do ajustar; done
E
chmod 755 /usr/local/sbin/athenea-red
printf '%s\n' '[Unit]' 'After=docker.service' 'Requires=docker.service' '[Service]' 'ExecStart=/usr/local/sbin/athenea-red' 'Restart=always' 'RestartSec=5' '[Install]' 'WantedBy=multi-user.target' > /etc/systemd/system/athenea-red.service
systemctl daemon-reload

# El proyecto llega con `git push`: cada envío deja aquí los archivos al día
[ -d /srv/athenea/.git ] || git init -q -b main /srv/athenea
git -C /srv/athenea config receive.denyCurrentBranch updateInstead
# Mientras se publica una versión no se le cambian los archivos: el envío se rechaza entero
cat > /srv/athenea/.git/hooks/push-to-checkout <<'E'
#!/bin/sh
set -e
exec 9> /var/lock/athenea-publicar; flock -n 9 || { echo 'Se está publicando otra versión: intenta cuando termine' >&2; exit 1; }
now=$(git rev-parse -q --verify HEAD || git hash-object -t tree /dev/null)
git update-index -q --refresh && git diff-files --quiet && git diff-index --quiet --cached "$now" -- || { echo 'En el servidor hay archivos cambiados a mano' >&2; exit 1; }
git read-tree -u -m "$now" "$1"
E
chmod 755 /srv/athenea/.git/hooks/push-to-checkout
systemctl enable --now docker >/dev/null 2>&1
systemctl enable --now athenea-red >/dev/null 2>&1
echo "Listo: $(. /etc/os-release; echo "$PRETTY_NAME"), $(docker --version), $(docker compose version | head -1)"
[ ! -e /var/run/reboot-required ] || echo 'Hay que reiniciar para terminar de actualizar'
