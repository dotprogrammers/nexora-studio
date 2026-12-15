#!/bin/bash
set -euo pipefail
cd /opt/rulstudio-cindy
original=/opt/rulstudio-deploy/download/host.zip
[[ -s "$original" ]]
if [[ ! -f harness/runtime/.state/installation.json ]]; then
 install -o root -g rulcindy -m 0640 "$original" ./host.zip
 runuser -u rulcindy -- python3 harness/runtime/runtime.py install --artifact "$PWD/host.zip"
 rm ./host.zip
fi
runuser -u rulcindy -- python3 harness/runtime/runtime.py configure
install -m 0644 infra/rulstudio-cindy.service /etc/systemd/system/rulstudio-cindy.service
systemctl daemon-reload
systemctl enable --now rulstudio-cindy
