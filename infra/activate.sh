#!/bin/bash
set -euo pipefail
cd /var/www/studio.cuteadmoa.site
if ! grep -q STUDIO_PYTHON /etc/nexora/app.env; then echo 'STUDIO_PYTHON=/opt/nexora-deploy/media/bin/python' >>/etc/nexora/app.env; fi
ln -sfn /etc/nexora/app.env api/.env
mkdir -p api/storage/{app/private,logs,framework/{views,cache/data,sessions}} api/bootstrap/cache
chown -R nexora:nexora api/storage api/bootstrap/cache
chmod 700 api/storage api/bootstrap/cache
command -v restorecon >/dev/null && restorecon -RF api/storage api/bootstrap/cache || true
command -v chcon >/dev/null && chcon -Rt httpd_sys_rw_content_t api/storage api/bootstrap/cache || true
command -v chcon >/dev/null && chcon -t httpd_sys_content_t /etc/nexora/app.env || true
install -m 644 infra/nexora-worker.service infra/nexora-media.service /etc/systemd/system/
cd api
runuser -u nexora -- php artisan package:discover --quiet
runuser -u nexora -- php artisan migrate --force
systemctl daemon-reload
systemctl enable --now nexora-worker nexora-media
systemctl restart nexora-worker nexora
sleep 2
systemctl is-active nexora-worker nexora nexora-media
