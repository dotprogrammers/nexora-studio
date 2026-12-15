#!/bin/bash
# Run from the extracted, reviewed repository root. No model test or approval is automatic.
set -euo pipefail
install -m 0644 harness/runtime/review.py /opt/rulstudio-cindy/harness/runtime/review.py
install -m 0644 infra/rulstudio-review.socket infra/rulstudio-review@.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now rulstudio-review.socket
systemctl is-active rulstudio-review.socket
