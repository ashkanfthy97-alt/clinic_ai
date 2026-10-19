#!/usr/bin/env bash
set -euo pipefail
umask 077
exec 9>/run/lock/clinicai-ops.lock
flock -w 180 9
cd /opt/n8n
install -d -m 700 /opt/n8n/backups
recipient=$(cat /opt/clinicai/shared/backup-recipient.txt)
stamp=$(date -u +%Y%m%dT%H%M%SZ)
archive="/opt/n8n/backups/n8n-${stamp}.tar.age"
docker compose stop -t 30 n8n
trap 'docker compose start n8n >/dev/null' EXIT
tar -C /opt/n8n -cf - data .env compose.yml bootstrap-access.txt |
  age -r "$recipient" -o "${archive}.partial"
mv "${archive}.partial" "$archive"
docker compose start n8n
trap - EXIT
find /opt/n8n/backups -maxdepth 1 -name 'n8n-*.tar.age' -type f -mtime +7 -delete
printf 'Encrypted n8n backup created: %s\n' "$archive"
