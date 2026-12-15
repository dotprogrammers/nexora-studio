#!/bin/bash
set -euo pipefail
umask 077
cd /var/backups/rulstudio
day=$(date +%F)
runuser -u postgres -- pg_dump -Fc rulstudio > "$day.dump.part"
pg_restore -l "$day.dump.part" >/dev/null
mv "$day.dump.part" "$day.dump"
tar -czf "$day.files.part" -C /var/www/studio.rultest5.com/api/storage/app private
mv "$day.files.part" "$day.files.tar.gz"
find . -maxdepth 1 -type f \( -name '*.dump' -o -name '*.files.tar.gz' \) -mtime +13 -delete
