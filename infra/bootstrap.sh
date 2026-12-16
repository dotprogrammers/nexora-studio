#!/bin/bash
set -euo pipefail
domain=studio.cuteadmoa.site
base=/var/www/$domain
test ! -e "$base"
! ss -ltnH | grep -q ':8456 '
test ! -e /etc/nginx/conf.d/$domain.conf
useradd --system --home-dir "$base" --shell /sbin/nologin nexora
install -d -m 755 "$base" "$base/web" "$base/webroot" "$base/acme"
install -d -m 750 -o root -g nexora "$base/api" /etc/nexora
install -d -m 700 -o nexora -g nexora "$base/state"
PGHOST=127.0.0.1 PGUSER=postgres psql -v ON_ERROR_STOP=1 -q -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='nexora') THEN CREATE USER nexora NOCREATEDB NOCREATEROLE NOSUPERUSER; END IF; END \$\$;"
PGHOST=127.0.0.1 PGUSER=postgres psql -v ON_ERROR_STOP=1 -q -tc "SELECT 1 FROM pg_database WHERE datname='nexora'" | grep -q 1 || PGHOST=127.0.0.1 PGUSER=postgres createdb -O nexora nexora
pass=$(openssl rand -hex 32)
PGHOST=127.0.0.1 PGUSER=postgres psql -v ON_ERROR_STOP=1 -q <<SQL
ALTER ROLE nexora PASSWORD '$pass';
REVOKE ALL ON DATABASE nexora FROM PUBLIC;
SQL
umask 077
cat >/etc/nexora/app.env <<ENV
APP_NAME="Nexora Studio"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://$domain
APP_KEY=base64:$(openssl rand -base64 32)
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=nexora
DB_USERNAME=nexora
DB_PASSWORD=$pass
SESSION_DRIVER=database
SESSION_COOKIE=nexora_session
SESSION_SECURE_COOKIE=true
SESSION_ENCRYPT=true
CACHE_STORE=database
QUEUE_CONNECTION=database
LOG_CHANNEL=daily
LOG_LEVEL=warning
ENV
chgrp nexora /etc/nexora/app.env; chmod 640 /etc/nexora/app.env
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
command -v restorecon >/dev/null && restorecon -RF "$base" /etc/nginx/conf.d/$domain.conf || true
nginx -t 2>&1|tail -2 && systemctl reload nginx
certbot certonly --non-interactive --agree-tos --webroot -w "$base/acme" -d "$domain" --keep-until-expiring
