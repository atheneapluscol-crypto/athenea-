#!/bin/sh
# Prepara un Ubuntu recién instalado para recibir el proyecto. Se puede repetir: lo que ya está, no lo toca.
#   ssh athenea 'cat > servidor.sh && sh servidor.sh' < deploy/servidor.sh
set -eu
export DEBIAN_FRONTEND=noninteractive
[ -s /root/.ssh/authorized_keys ] || { echo 'Primero agrega tu llave: después de esto no se entra con contraseña'; exit 1; }

apt-get update -q >/dev/null
apt-get -yq -o Dpkg::Options::=--force-confold upgrade >/dev/null
apt-get install -yq ufw unattended-upgrades git >/dev/null
command -v docker >/dev/null || apt-get install -yq docker.io docker-compose-v2 docker-buildx >/dev/null

# Solo con llave
printf '%s\n' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no' 'PermitRootLogin prohibit-password' 'X11Forwarding no' > /etc/ssh/sshd_config.d/00-athenea.conf
sshd -t && systemctl reload ssh

# Lo único que entra es SSH: la página sale por el túnel. Ojo: Docker se salta esto si un puerto se publica sin 127.0.0.1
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
printf '%s\n' 'vm.swappiness=10' 'vm.overcommit_memory=1' 'net.core.somaxconn=4096' 'net.core.rmem_max=7500000' 'net.core.wmem_max=7500000' > /etc/sysctl.d/60-athenea.conf
sysctl -q --system >/dev/null

# El proyecto llega con `git push`: cada envío deja aquí los archivos al día
[ -d /srv/athenea/.git ] || git init -q -b main /srv/athenea
git -C /srv/athenea config receive.denyCurrentBranch updateInstead
# La llave con la que publica GitHub, si se da: LLAVE_GITHUB='ssh-ed25519 …' delante de `sh servidor.sh`
if [ -n "${LLAVE_GITHUB:-}" ] && ! grep -qF "$LLAVE_GITHUB" /root/.ssh/authorized_keys; then
  echo "restrict,command=\"sh /srv/athenea/deploy/porteria.sh\" $LLAVE_GITHUB" >> /root/.ssh/authorized_keys
fi
systemctl enable --now docker >/dev/null 2>&1
echo "Listo: $(. /etc/os-release; echo "$PRETTY_NAME"), $(docker --version), $(docker compose version | head -1)"
[ ! -e /var/run/reboot-required ] || echo 'Hay que reiniciar para terminar de actualizar'
