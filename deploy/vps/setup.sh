#!/usr/bin/env bash
# HK-RIS — pemasangan pertama di VPS Ubuntu 24.04 (bisa dijalankan ulang dengan aman).
#
#   sudo bash setup.sh --domain absen.hutankertas.id --repo git@github.com:<akun>/hk-ris.git
#
# Opsi:
#   --domain D       subdomain HK-RIS (wajib), DNS A record harus sudah menunjuk ke IP VPS ini
#   --repo URL       repo git (SSH) berisi HK-RIS (wajib)
#   --branch B       bawaan: main
#   --port P         port lokal aplikasi (hanya 127.0.0.1), bawaan 3440
#   --no-ssl         lewati Certbot (mis. DNS belum siap; jalankan ulang nanti)
#   --key FILE       pakai private key yang sudah terdaftar sebagai deploy key (mis. key yang
#                    dipakai root untuk clone awal), supaya cukup SATU deploy key di GitHub
#
# Prinsip (VPS ini bisa dipakai aplikasi lain):
#   - Node 22 dipasang TERISOLASI di /opt/hk-ris/node, tidak menyentuh Node sistem.
#   - Konfigurasi Nginx situs lain dan firewall tidak diubah; hanya menambah situs hk-ris.
#   - MySQL/MariaDB yang sudah ada dipakai; bila belum ada, MariaDB dipasang.
#   - Rahasia (password DB, token) dibuat acak dan disimpan di /etc/hk-ris/hk-ris.env (root:hkris 0640).
set -euo pipefail

DOMAIN=""
REPO=""
BRANCH="main"
APP_PORT="3440"
SSL=1
KEY_SRC=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain) DOMAIN="$2"; shift 2 ;;
    --repo) REPO="$2"; shift 2 ;;
    --branch) BRANCH="$2"; shift 2 ;;
    --port) APP_PORT="$2"; shift 2 ;;
    --no-ssl) SSL=0; shift ;;
    --key) KEY_SRC="$2"; shift 2 ;;
    *) echo "Opsi tidak dikenal: $1" >&2; exit 2 ;;
  esac
done

say() { printf '\n\033[1;32m== %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!! %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mXX %s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "Jalankan dengan sudo."
[[ -n "$DOMAIN" && -n "$REPO" ]] || die "Wajib: --domain dan --repo. Lihat komentar di atas file ini."
[[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Domain tidak valid: $DOMAIN"
[[ "$APP_PORT" =~ ^[0-9]{4,5}$ ]] || die "Port tidak valid: $APP_PORT"
. /etc/os-release
[[ "${ID:-}" == "ubuntu" ]] || warn "Skrip ini diuji untuk Ubuntu 24.04; OS ini: ${PRETTY_NAME:-?}"

BASE=/opt/hk-ris
ENV_DIR=/etc/hk-ris
ENV_FILE=$ENV_DIR/hk-ris.env
NODE_DIR=$BASE/node
SVC=hk-ris

if ss -ltn "( sport = :$APP_PORT )" | grep -q LISTEN && ! systemctl is-active --quiet $SVC; then
  die "Port $APP_PORT sudah dipakai aplikasi lain. Pilih port lain dengan --port."
fi

mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
swap_mb=$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)
if (( mem_mb + swap_mb < 2048 )); then
  warn "RAM+swap ${mem_mb}+${swap_mb} MB. Build Next.js butuh ±2 GB; pertimbangkan menambah swap (lihat docs/deploy-vps.md)."
fi

say "1/9 Paket sistem (git, nginx, certbot, curl)"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates xz-utils nginx certbot python3-certbot-nginx >/dev/null

say "2/9 Database"
if command -v mysql >/dev/null 2>&1 || command -v mariadb >/dev/null 2>&1; then
  echo "MySQL/MariaDB sudah terpasang — dipakai bersama (database terpisah: hk_ris)."
else
  apt-get install -y -qq mariadb-server >/dev/null
  systemctl enable --now mariadb >/dev/null
  echo "MariaDB dipasang."
fi
MYSQL=$(command -v mariadb || command -v mysql)
if ! $MYSQL -e "SELECT 1" >/dev/null 2>&1; then
  die "Tidak bisa masuk MySQL sebagai root lewat socket. Minta pemilik VPS membuat database 'hk_ris' + user 'hkris'@'localhost', lalu isi DB_* di $ENV_FILE secara manual dan jalankan ulang skrip ini."
fi

say "3/9 User sistem 'hkris' dan folder"
id hkris >/dev/null 2>&1 || useradd --system --home-dir $BASE --shell /bin/bash hkris
mkdir -p $BASE/releases $BASE/.ssh $ENV_DIR /var/backups/hk-ris
chown hkris:hkris $BASE $BASE/releases
chmod 700 $BASE/.ssh /var/backups/hk-ris
chown hkris:hkris $BASE/.ssh

say "4/9 Node.js 22 terisolasi di $NODE_DIR"
arch=$(uname -m); case "$arch" in x86_64) narch=x64 ;; aarch64) narch=arm64 ;; *) die "Arsitektur $arch tidak didukung" ;; esac
if [[ ! -x $NODE_DIR/bin/node ]] || [[ "$($NODE_DIR/bin/node -p 'process.versions.node.split(".")[0]')" != "22" ]]; then
  tmp=$(mktemp -d)
  curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt -o "$tmp/SHASUMS256.txt"
  file=$(grep -o "node-v22[0-9.]*-linux-$narch.tar.xz" "$tmp/SHASUMS256.txt" | head -1)
  [[ -n "$file" ]] || die "Tidak menemukan paket Node 22 untuk $narch"
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/$file" -o "$tmp/$file"
  (cd "$tmp" && grep " $file\$" SHASUMS256.txt | sha256sum -c - >/dev/null) || die "Checksum Node tidak cocok"
  rm -rf $NODE_DIR && mkdir -p $NODE_DIR
  tar -xJf "$tmp/$file" -C $NODE_DIR --strip-components=1
  rm -rf "$tmp"
fi
echo "Node $($NODE_DIR/bin/node -v) (sistem tidak diubah)"

say "5/9 Akses repo (deploy key read-only)"
KEY=$BASE/.ssh/id_ed25519
if [[ ! -f $KEY && -n "$KEY_SRC" ]]; then
  [[ -f "$KEY_SRC" ]] || die "File key tidak ada: $KEY_SRC"
  install -o hkris -g hkris -m 600 "$KEY_SRC" $KEY
  ssh-keygen -y -f $KEY > $KEY.pub
  chown hkris:hkris $KEY.pub
  echo "Deploy key diambil dari $KEY_SRC (salinan root boleh dihapus setelah setup selesai)."
fi
if [[ ! -f $KEY ]]; then
  sudo -u hkris ssh-keygen -q -t ed25519 -N "" -C "hk-ris-vps-deploy" -f $KEY
fi
host=$(sed -E 's#^(ssh://)?([^@]+@)?([^:/]+).*#\3#' <<<"$REPO")
sudo -u hkris bash -c "ssh-keyscan -t ed25519 '$host' >> $BASE/.ssh/known_hosts 2>/dev/null; sort -u -o $BASE/.ssh/known_hosts $BASE/.ssh/known_hosts"
until sudo -u hkris git ls-remote --heads "$REPO" "$BRANCH" >/dev/null 2>&1; do
  echo
  echo "Tambahkan public key ini sebagai Deploy key (READ-ONLY) di repo GitHub:"
  echo "  GitHub → repo → Settings → Deploy keys → Add deploy key"
  echo
  cat $KEY.pub
  echo
  read -r -p "Sudah ditambahkan? Tekan Enter untuk cek ulang (Ctrl+C untuk batal)… " _
done
if [[ ! -d $BASE/repo/.git ]]; then
  sudo -u hkris git clone -q --branch "$BRANCH" "$REPO" $BASE/repo
fi
sudo -u hkris git -C $BASE/repo remote set-url origin "$REPO"

say "6/9 Database hk_ris + file env"
rand() { head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
if [[ ! -f $ENV_FILE ]]; then
  DB_PASS=$(rand 32)
  ADMIN_PASS="Hk$(rand 14)7"
  $MYSQL <<SQL
CREATE DATABASE IF NOT EXISTS hk_ris CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'hkris'@'localhost' IDENTIFIED BY '$DB_PASS';
ALTER USER 'hkris'@'localhost' IDENTIFIED BY '$DB_PASS';
GRANT ALL PRIVILEGES ON hk_ris.* TO 'hkris'@'localhost';
FLUSH PRIVILEGES;
SQL
  (umask 027; cat > $ENV_FILE) <<ENV
# HK-RIS produksi — dibuat setup.sh $(date -Iseconds). Rahasia: jangan disalin ke chat/repo.
NODE_ENV=production
HOST=127.0.0.1
PORT=$APP_PORT
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=hk_ris
DB_USER=hkris
DB_PASSWORD=$DB_PASS
# Admin HR pertama. Hapus baris ADMIN_PASSWORD setelah login pertama berhasil.
ADMIN_LOGIN=adminhr
ADMIN_PASSWORD=$ADMIN_PASS
CRON_TOKEN=$(rand 40)
APP_URL=https://$DOMAIN
NEXT_TELEMETRY_DISABLED=1
ENV
  chown root:hkris $ENV_FILE
  chmod 640 $ENV_FILE
  FIRST_ADMIN_PASS=$ADMIN_PASS
  echo "Env dibuat: $ENV_FILE"
else
  sed -i "s/^PORT=.*/PORT=$APP_PORT/" $ENV_FILE
  echo "Env sudah ada, dipakai apa adanya: $ENV_FILE"
fi

say "7/9 Layanan systemd"
install -m 644 $BASE/repo/deploy/vps/hk-ris.service /etc/systemd/system/$SVC.service
systemctl daemon-reload
systemctl enable $SVC >/dev/null

say "8/9 Build & rilis pertama"
bash $BASE/repo/deploy/vps/deploy.sh --branch "$BRANCH"

say "9/9 Nginx + SSL"
SITE=/etc/nginx/sites-available/hk-ris
if [[ -f $SITE ]]; then
  echo "Situs Nginx hk-ris sudah ada — tidak ditimpa ($SITE)."
else
  sed -e "s/__DOMAIN__/$DOMAIN/g" -e "s/__PORT__/$APP_PORT/g" $BASE/repo/deploy/vps/nginx-hk-ris.conf > $SITE
  ln -sf $SITE /etc/nginx/sites-enabled/hk-ris
fi
nginx -t
systemctl reload nginx
if [[ $SSL -eq 1 ]]; then
  ip=$(curl -fsS4 https://api.ipify.org || true)
  dns=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1 {print $1}') || dns=""
  if [[ -n "$ip" && "$dns" != "$ip" ]]; then
    warn "DNS $DOMAIN → '${dns:-tidak ada}', IP VPS ini → $ip. Arahkan A record dulu, lalu jalankan: sudo certbot --nginx -d $DOMAIN --redirect"
  else
    certbot --nginx -d "$DOMAIN" --redirect || warn "Certbot gagal; ulangi: sudo certbot --nginx -d $DOMAIN --redirect"
  fi
fi

cat > /etc/cron.d/hk-ris <<CRON
# HK-RIS: backup database harian + pembersihan foto lewat masa simpan.
SHELL=/bin/bash
30 2 * * * root bash $BASE/current/deploy/vps/harian.sh >> /var/log/hk-ris-harian.log 2>&1
CRON
chmod 644 /etc/cron.d/hk-ris

say "Selesai"
echo "URL           : https://$DOMAIN  (cek: https://$DOMAIN/healthz)"
echo "Layanan       : systemctl status $SVC   ·   log: journalctl -u $SVC -f"
echo "Update        : sudo bash $BASE/current/deploy/vps/deploy.sh"
if [[ -n "${FIRST_ADMIN_PASS:-}" ]]; then
  echo
  echo "Login Admin HR pertama (ditampilkan SEKALI, catat sekarang):"
  echo "  username: adminhr"
  echo "  password: $FIRST_ADMIN_PASS"
  echo "Setelah login & ganti password, hapus baris ADMIN_PASSWORD dari $ENV_FILE."
fi
