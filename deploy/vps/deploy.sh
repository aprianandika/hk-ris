#!/usr/bin/env bash
# HK-RIS — build rilis baru dari repo lalu aktifkan. Aplikasi lama tetap melayani selama build;
# bila rilis baru gagal health check, otomatis kembali ke rilis sebelumnya.
#
#   sudo bash /opt/hk-ris/current/deploy/vps/deploy.sh              # versi terbaru branch main
#   sudo bash /opt/hk-ris/current/deploy/vps/deploy.sh --ref ee64d91  # commit/tag tertentu (rollback)
set -euo pipefail

BASE=/opt/hk-ris
NODE_BIN=$BASE/node/bin
ENV_FILE=/etc/hk-ris/hk-ris.env
SVC=hk-ris
BRANCH=main
REF=""
KEEP=3
while [[ $# -gt 0 ]]; do
  case "$1" in
    --branch) BRANCH="$2"; shift 2 ;;
    --ref) REF="$2"; shift 2 ;;
    *) echo "Opsi tidak dikenal: $1" >&2; exit 2 ;;
  esac
done
[[ $EUID -eq 0 ]] || { echo "Jalankan dengan sudo." >&2; exit 1; }

as_app() { sudo -u hkris env HOME=$BASE PATH="$NODE_BIN:/usr/local/bin:/usr/bin:/bin" NEXT_TELEMETRY_DISABLED=1 "$@"; }

as_app git -C $BASE/repo fetch -q --prune origin
target=${REF:-origin/$BRANCH}
sha=$(as_app git -C $BASE/repo rev-parse --short=12 "$target^{commit}")
REL=$BASE/releases/$sha
echo "== Rilis $sha ($(as_app git -C $BASE/repo log -1 --format=%s "$sha"))"

if [[ ! -f $REL/.next/BUILD_ID ]]; then
  rm -rf "$REL"
  as_app mkdir -p "$REL"
  as_app bash -c "git -C $BASE/repo archive $sha | tar -x -C $REL"
  echo "== npm ci + build (aplikasi lama tetap jalan)…"
  as_app bash -c "cd $REL && npm ci --no-audit --no-fund --loglevel=error && npm run build"
else
  echo "== Build rilis ini sudah ada, langsung diaktifkan."
fi

prev=$(readlink -f $BASE/current 2>/dev/null || true)
ln -sfn "$REL" $BASE/current.next && mv -T $BASE/current.next $BASE/current
systemctl restart $SVC

port=$(grep -E '^PORT=' $ENV_FILE | cut -d= -f2)
ok=0
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:$port/healthz" 2>/dev/null | grep -q '"db":"ok"'; then ok=1; break; fi
  sleep 2
done
if [[ $ok -ne 1 ]]; then
  echo "XX Health check gagal untuk $sha. Log: journalctl -u $SVC -n 80" >&2
  if [[ -n "$prev" && "$prev" != "$REL" && -d "$prev" ]]; then
    ln -sfn "$prev" $BASE/current.next && mv -T $BASE/current.next $BASE/current
    systemctl restart $SVC
    echo "<< Dikembalikan ke rilis sebelumnya: $(basename "$prev")" >&2
  fi
  exit 1
fi
echo "== Aktif: $sha · $(curl -fsS "http://127.0.0.1:$port/healthz")"

# Simpan beberapa rilis terakhir untuk rollback cepat.
cur=$(readlink -f $BASE/current)
ls -1dt $BASE/releases/*/ 2>/dev/null | sed 's#/$##' | grep -vx "$cur" | tail -n +$KEEP | while read -r old; do rm -rf "$old"; done
