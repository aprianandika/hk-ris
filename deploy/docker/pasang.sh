#!/usr/bin/env bash
# HK-RIS — pemasangan di server Docker bersama (proxy nginx "yuka-proxy" + /var/www/edge-sites).
# Jalankan sebagai root dari clone repo:
#
#   bash /opt/hk-ris/src/deploy/docker/pasang.sh --domain absen.hutankertas.id
#
# Aman dijalankan ulang. Urutan: cek prasyarat → env rahasia → build & start container →
# sertifikat SSL (certbot standalone, pola yang sama dengan situs lain) → situs edge + reload proxy
# (dengan nginx -t; bila gagal, file HK-RIS ditarik kembali) → cron harian.
set -euo pipefail

DOMAIN=""
PROXY=yuka-proxy
PROXY_NET=yuka-post-backend_default
EDGE_DIR=/var/www/edge-sites
while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain) DOMAIN="$2"; shift 2 ;;
    --proxy) PROXY="$2"; shift 2 ;;
    --network) PROXY_NET="$2"; shift 2 ;;
    --edge-dir) EDGE_DIR="$2"; shift 2 ;;
    *) echo "Opsi tidak dikenal: $1" >&2; exit 2 ;;
  esac
done

say() { printf '\n\033[1;32m== %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!! %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mXX %s\033[0m\n' "$*" >&2; exit 1; }

SRC=$(cd "$(dirname "$0")/../.." && pwd)
BASE=/opt/hk-ris
DEPLOY=$BASE/deploy
ENV_FILE=$DEPLOY/hk-ris.env
COMPOSE=(docker compose -p hk-ris -f "$SRC/deploy/docker/compose.yml" --env-file "$ENV_FILE")
SITE=$EDGE_DIR/$DOMAIN.conf

[[ $EUID -eq 0 ]] || die "Jalankan sebagai root (Browser terminal hPanel sudah root)."
[[ "$DOMAIN" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "Wajib: --domain absen.hutankertas.id"

say "1/7 Cek prasyarat"
command -v docker >/dev/null || die "Docker tidak ada."
docker compose version >/dev/null || die "Docker Compose v2 tidak ada."
docker network inspect "$PROXY_NET" >/dev/null 2>&1 || die "Network proxy '$PROXY_NET' tidak ada."
[[ "$(docker inspect -f '{{.State.Running}}' "$PROXY" 2>/dev/null)" == "true" ]] || die "Container proxy '$PROXY' tidak jalan."
[[ -d "$EDGE_DIR" ]] || die "Folder situs edge '$EDGE_DIR' tidak ada."
inc=$(docker exec "$PROXY" sh -c "grep -rhoE 'include[[:space:]]+/etc/nginx/edge-sites/[^;]*' /etc/nginx/ 2>/dev/null | head -1" || true)
[[ -n "$inc" ]] || die "Proxy tidak meng-include /etc/nginx/edge-sites/. Hubungi pemilik server; konfigurasi proxy TIDAK diubah."
pattern=${inc##* }
echo "Proxy meng-include: $pattern"
case "$pattern" in
  */\*.conf | */\* ) ;;
  *) die "Pola include tidak dikenali ($pattern). Konfigurasi proxy TIDAK diubah." ;;
esac
command -v certbot >/dev/null || die "certbot tidak ada di host."
ip=$(curl -fsS4 -m 10 https://api.ipify.org || true)
dns=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR==1 {print $1}') || dns=""
[[ -n "$ip" && "$dns" == "$ip" ]] || die "DNS $DOMAIN → '${dns:-kosong}', IP server → '${ip:-?}'. Arahkan A record dulu."
echo "OK: docker, proxy $PROXY, network $PROXY_NET, DNS $DOMAIN → $ip"

say "2/7 Env rahasia ($ENV_FILE)"
mkdir -p "$DEPLOY" /var/backups/hk-ris
chmod 700 "$DEPLOY" /var/backups/hk-ris
rand() { head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c "$1"; }
FIRST_ADMIN_PASS=""
if [[ ! -f "$ENV_FILE" ]]; then
  FIRST_ADMIN_PASS="Hk$(rand 14)7"
  (umask 077; cat > "$ENV_FILE") <<ENV
# HK-RIS produksi — dibuat pasang.sh $(date -Iseconds). RAHASIA: jangan disalin ke chat/repo.
DB_PASSWORD=$(rand 32)
DB_ROOT_PASSWORD=$(rand 32)
ADMIN_LOGIN=adminhr
# Hapus baris ADMIN_PASSWORD setelah login pertama berhasil, lalu jalankan perbarui.sh.
ADMIN_PASSWORD=$FIRST_ADMIN_PASS
CRON_TOKEN=$(rand 40)
PROXY_NETWORK=$PROXY_NET
DOMAIN=$DOMAIN
ENV
  echo "Env dibuat."
else
  echo "Env sudah ada — dipakai apa adanya."
fi

say "3/7 Build image & jalankan container (±3–6 menit build pertama)"
"${COMPOSE[@]}" up -d --build
ok=0
for _ in $(seq 1 60); do
  if docker exec hk-ris-app wget -qO- http://127.0.0.1:3440/healthz 2>/dev/null | grep -q '"db":"ok"'; then ok=1; break; fi
  sleep 3
done
[[ $ok -eq 1 ]] || die "HK-RIS belum sehat. Cek: docker logs --tail 80 hk-ris-app"
echo "HK-RIS jalan: $(docker exec hk-ris-app wget -qO- http://127.0.0.1:3440/healthz)"

say "4/7 Sertifikat SSL $DOMAIN"
if [[ -f /etc/letsencrypt/live/$DOMAIN/fullchain.pem ]]; then
  echo "Sertifikat sudah ada."
else
  warn "Certbot standalone menghentikan '$PROXY' ±10–30 detik (semua situs di server ini sebentar tidak bisa diakses)."
  warn "Ini cara yang sama dengan perpanjangan sertifikat situs lain di server ini."
  read -r -p "Lanjut sekarang? [y/N] " jawab
  [[ "$jawab" =~ ^[yY]$ ]] || die "Dibatalkan. Jalankan ulang skrip ini saat siap (container HK-RIS tetap jalan)."
  certbot certonly --standalone -d "$DOMAIN" --non-interactive \
    --pre-hook "docker stop $PROXY || true" --post-hook "docker start $PROXY || true" \
    || { docker start "$PROXY" >/dev/null 2>&1 || true; die "Certbot gagal. Proxy sudah dinyalakan lagi. Lihat /var/log/letsencrypt/letsencrypt.log"; }
  for _ in $(seq 1 20); do [[ "$(docker inspect -f '{{.State.Running}}' "$PROXY")" == "true" ]] && break; sleep 1; done
fi

say "5/7 Situs edge + reload proxy"
if [[ -f "$SITE" ]]; then
  echo "Situs sudah ada — tidak ditimpa: $SITE"
else
  sed "s/__DOMAIN__/$DOMAIN/g" "$SRC/deploy/docker/edge-site.conf" > "$SITE"
  chmod 644 "$SITE"
  echo "Ditulis: $SITE"
fi
if ! docker exec "$PROXY" nginx -t; then
  mv "$SITE" "$SITE.gagal"
  docker exec "$PROXY" nginx -t >/dev/null 2>&1 || true
  die "Konfigurasi ditolak nginx. File HK-RIS dipindah ke $SITE.gagal; proxy TIDAK di-reload, situs lain aman."
fi
docker exec "$PROXY" nginx -s reload
sleep 2

say "6/7 Uji dari luar"
code=$(curl -s -o /dev/null -w '%{http_code}' --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/healthz" || true)
body=$(curl -s --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/healthz" || true)
echo "https://$DOMAIN/healthz → $code $body"
[[ "$code" == "200" ]] || warn "Belum 200. Cek: docker logs --tail 50 $PROXY"

say "7/7 Cron harian (backup database + pembersihan foto) & perpanjangan SSL"
cat > /etc/cron.d/hk-ris <<CRON
# HK-RIS: backup database harian 02:30 + pembersihan foto lewat masa simpan.
SHELL=/bin/bash
30 2 * * * root bash $SRC/deploy/docker/harian.sh >> /var/log/hk-ris-harian.log 2>&1
CRON
chmod 644 /etc/cron.d/hk-ris
grep -q '^pre_hook' "/etc/letsencrypt/renewal/$DOMAIN.conf" 2>/dev/null && echo "Perpanjangan SSL otomatis lewat certbot.timer (hook stop/start proxy tersimpan)."

say "Selesai"
echo "URL      : https://$DOMAIN"
echo "Status   : docker ps --filter name=hk-ris   ·   log: docker logs -f hk-ris-app"
echo "Update   : bash $SRC/deploy/docker/perbarui.sh"
if [[ -n "$FIRST_ADMIN_PASS" ]]; then
  echo
  echo "Login Admin HR pertama (ditampilkan SEKALI, catat sekarang):"
  echo "  username: adminhr"
  echo "  password: $FIRST_ADMIN_PASS"
  echo "Setelah login & ganti password: hapus baris ADMIN_PASSWORD di $ENV_FILE lalu jalankan perbarui.sh."
fi
