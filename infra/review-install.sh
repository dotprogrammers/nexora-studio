#!/bin/bash
# Run from the extracted, reviewed repository root. No model test or approval is automatic.
set -euo pipefail
root=/opt/rulstudio-cindy/harness
install -d -m 0755 "$root/extensions"
for name in engineering-index.json extensions/registry.json runtime/review.py; do
  install -m 0644 "harness/$name" "$root/$name.next"
  mv -f "$root/$name.next" "$root/$name"
done
# Offline compatibility check. No request is sent to the Host or any model.
runuser -u rulcindy -- python3 -B - "$root" <<'PYTHON'
from pathlib import Path
import json, runpy, sys
root=Path(sys.argv[1])
review=runpy.run_path(str(root/'runtime/review.py'))
extra=json.loads((root/'extensions/registry.json').read_text())['agents']
ids=[p['id'] for p in extra]
assert len(set(ids))>=6
_, prompt=review['chat_payload']({'model':review['MODELS'][0], 'roles':ids})
assert all(role['name'] in prompt for role in extra)
guides=json.loads((root/'engineering-index.json').read_text())
owners=sorted({role for item in guides.values() for role in item['agentIds']})
_, text=review['chat_payload']({'model':review['MODELS'][0], 'roles':owners, 'engineering':True})
assert len(guides)==8 and all(name in text for name in guides)
print('Installed specialist roles and engineering guides verified offline:',len(ids),len(guides))
PYTHON
install -m 0644 infra/rulstudio-review.socket infra/rulstudio-review@.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now rulstudio-review.socket
systemctl is-active rulstudio-review.socket
