#!/bin/bash
set -euo pipefail
cd /var/www/studio.rultest5.com
if ! grep -q STUDIO_PYTHON /etc/rulstudio/app.env; then echo 'STUDIO_PYTHON=/opt/rulstudio-deploy/venv/bin/python' >>/etc/rulstudio/app.env; fi
ln -sfn /etc/rulstudio/app.env api/.env
mkdir -p api/storage/{app/private,logs,framework/{views,cache/data,sessions}} api/bootstrap/cache
chown -R rulstudio:rulstudio api/storage api/bootstrap/cache
chmod 700 api/storage api/bootstrap/cache
restorecon -RF api/storage api/bootstrap/cache
chcon -Rt httpd_sys_rw_content_t api/storage api/bootstrap/cache
chcon -t httpd_sys_content_t /etc/rulstudio/app.env
install -m 644 infra/rulstudio-worker.service infra/rulstudio-media.service /etc/systemd/system/
cd api
runuser -u rulstudio -- /usr/local/bin/php artisan package:discover --quiet
runuser -u rulstudio -- /usr/local/bin/php artisan migrate --force
systemctl daemon-reload
systemctl enable --now rulstudio-worker rulstudio-media
systemctl restart rulstudio-worker rulstudio
sleep 2
systemctl is-active rulstudio-worker rulstudio rulstudio-media
