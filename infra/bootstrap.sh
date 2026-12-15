#!/bin/bash
set -euo pipefail
domain=studio.rultest5.com
base=/var/www/$domain
test ! -e "$base"
! ss -ltnH | grep -q ':8456 '
test ! -e /etc/nginx/conf.d/$domain.conf
useradd --system --home-dir "$base" --shell /sbin/nologin rulstudio
install -d -m 755 "$base" "$base/web" "$base/acme"
install -d -m 750 -o root -g rulstudio "$base/api" /etc/rulstudio
install -d -m 700 -o rulstudio -g rulstudio "$base/state"
sudo -u postgres createuser --no-createdb --no-createrole --no-superuser rulstudio
sudo -u postgres createdb -O rulstudio rulstudio
pass=$(openssl rand -hex 32)
sudo -u postgres psql -v ON_ERROR_STOP=1 -q <<SQL
ALTER ROLE rulstudio PASSWORD '$pass';
REVOKE ALL ON DATABASE rulstudio FROM PUBLIC;
SQL
umask 077
cat >/etc/rulstudio/app.env <<ENV
APP_NAME="Riseup Labs Studio"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://$domain
APP_KEY=base64:$(openssl rand -base64 32)
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=rulstudio
DB_USERNAME=rulstudio
DB_PASSWORD=$pass
SESSION_DRIVER=database
SESSION_COOKIE=rulstudio_session
SESSION_SECURE_COOKIE=true
SESSION_ENCRYPT=true
CACHE_STORE=database
QUEUE_CONNECTION=database
LOG_CHANNEL=daily
LOG_LEVEL=warning
ENV
chgrp rulstudio /etc/rulstudio/app.env; chmod 640 /etc/rulstudio/app.env
umask 022
cat >/etc/nginx/conf.d/$domain.conf <<NGINX
server {
 listen 80;
 server_name $domain;
 root $base/acme;
 location /.well-known/acme-challenge/ { try_files \$uri =404; }
 location / { return 302 https://\$host\$request_uri; }
}
NGINX
restorecon -RF "$base" /etc/nginx/conf.d/$domain.conf
nginx -t 2>&1|tail -2 && systemctl reload nginx
certbot certonly --non-interactive --agree-tos --webroot -w "$base/acme" -d "$domain" --keep-until-expiring
