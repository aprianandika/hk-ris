#!/usr/bin/env bash
# HK-RIS — ambil versi terbaru dari GitHub, build image baru, ganti container.
# Container lama tetap melayani selama build; database tidak disentuh (migrasi otomatis saat start).
#
#   bash /opt/hk-ris/src/deploy/docker/perbarui.sh            # versi terbaru main
#   bash /opt/hk-ris/src/deploy/docker/perbarui.sh <commit>   # versi tertentu (rollback)
set -euo pipefail

SRC=$(cd "$(dirname "$0")/../.." && pwd)
ENV_FILE=/opt/hk-ris/deploy/hk-ris.env
KEY=/root/.ssh/hk-ris_deploy
REF=${1:-origin/main}
[[ $EUID -eq 0 ]] || { echo "Jalankan sebagai root." >&2; exit 1; }

if [[ -f $KEY ]]; then
  export GIT_SSH_COMMAND="ssh -i $KEY -o IdentitiesOnly=yes"
  git -C "$SRC" fetch -q --prune origin
else
  echo "Deploy key $KEY belum ada: memakai commit yang sudah dikirim ke server (git bundle)."
fi
prev=$(git -C "$SRC" rev-parse --short HEAD)
git -C "$SRC" checkout -q --detach "$REF"
now=$(git -C "$SRC" rev-parse --short HEAD)
echo "== $prev → $now ($(git -C "$SRC" log -1 --format=%s))"

COMPOSE=(docker compose -p hk-ris -f "$SRC/deploy/docker/compose.yml" --env-file "$ENV_FILE")
"${COMPOSE[@]}" build app
"${COMPOSE[@]}" up -d
for _ in $(seq 1 60); do
  if docker exec hk-ris-app wget -qO- http://127.0.0.1:3440/healthz 2>/dev/null | grep -q '"db":"ok"'; then
    echo "== Aktif: $now · $(docker exec hk-ris-app wget -qO- http://127.0.0.1:3440/healthz)"
    docker image prune -f >/dev/null 2>&1 || true
    exit 0
  fi
  sleep 3
done
echo "XX Versi $now belum sehat. Log: docker logs --tail 80 hk-ris-app" >&2
echo "   Kembali ke versi sebelumnya: bash $0 $prev" >&2
exit 1
