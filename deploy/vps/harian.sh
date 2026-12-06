#!/usr/bin/env bash
# HK-RIS — tugas harian (cron 02:30, dipasang setup.sh):
#   1. backup database ke /var/backups/hk-ris (gzip, hanya root, disimpan 14 hari)
#   2. pembersihan foto selfie yang lewat masa simpan (/api/cron/purge)
set -euo pipefail

ENV_FILE=/etc/hk-ris/hk-ris.env
DIR=/var/backups/hk-ris
KEEP_DAYS=14
get() { grep -E "^$1=" "$ENV_FILE" | head -1 | cut -d= -f2-; }

umask 077
mkdir -p "$DIR"
cnf=$(mktemp)
trap 'rm -f "$cnf"' EXIT
printf '[client]\nuser=%s\npassword=%s\nhost=%s\nport=%s\n' "$(get DB_USER)" "$(get DB_PASSWORD)" "$(get DB_HOST)" "$(get DB_PORT)" > "$cnf"
DUMP=$(command -v mariadb-dump || command -v mysqldump)
out="$DIR/hk_ris-$(date +%F).sql.gz"
"$DUMP" --defaults-extra-file="$cnf" --single-transaction --hex-blob --no-tablespaces "$(get DB_NAME)" | gzip -9 > "$out.tmp"
mv "$out.tmp" "$out"
find "$DIR" -name 'hk_ris-*.sql.gz' -mtime +$KEEP_DAYS -delete
echo "$(date -Iseconds) backup $(du -h "$out" | cut -f1) $out"

token=$(get CRON_TOKEN)
if [[ -n "$token" ]]; then
  echo "$(date -Iseconds) purge $(curl -fsS -X POST -H "Authorization: Bearer $token" "http://127.0.0.1:$(get PORT)/api/cron/purge")"
fi
