#!/usr/bin/env bash
# HK-RIS (Docker) — tugas harian dari /etc/cron.d/hk-ris:
#   1. backup database → /var/backups/hk-ris (gzip, root saja, disimpan 14 hari)
#   2. pembersihan foto selfie lewat masa simpan (/api/cron/purge)
set -euo pipefail

ENV_FILE=/opt/hk-ris/deploy/hk-ris.env
DIR=/var/backups/hk-ris
KEEP_DAYS=14
get() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2-; }

umask 077
mkdir -p "$DIR"
out="$DIR/hk_ris-$(date +%F).sql.gz"
# Password lewat env di dalam container (tidak muncul di daftar proses host).
docker exec -e MYSQL_PWD="$(get DB_PASSWORD)" hk-ris-db \
  mariadb-dump -u hkris --single-transaction --hex-blob --no-tablespaces hk_ris | gzip -9 > "$out.tmp"
mv "$out.tmp" "$out"
find "$DIR" -name 'hk_ris-*.sql.gz' -mtime +$KEEP_DAYS -delete
echo "$(date -Iseconds) backup $(du -h "$out" | cut -f1) $out"

token=$(get CRON_TOKEN)
if [[ -n "$token" ]]; then
  echo "$(date -Iseconds) purge $(docker exec hk-ris-app wget -qO- --header="Authorization: Bearer $token" --post-data= http://127.0.0.1:3440/api/cron/purge)"
fi
