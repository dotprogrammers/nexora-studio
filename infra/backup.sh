#!/bin/bash
set -euo pipefail
umask 077
install -d -m 700 /var/backups/nexora
cd /var/backups/nexora
day=$(date +%F)
PGHOST=127.0.0.1 PGUSER=postgres pg_dump -Fc nexora > "$day.dump.part"
pg_restore -l "$day.dump.part" >/dev/null
mv "$day.dump.part" "$day.dump"
tar -czf "$day.files.part" -C /var/www/studio.cuteadmoa.site/api/storage/app private
mv "$day.files.part" "$day.files.tar.gz"
find . -maxdepth 1 -type f \( -name '*.dump' -o -name '*.files.tar.gz' \) -mtime +13 -delete
