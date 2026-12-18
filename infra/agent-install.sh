#!/bin/bash
# Install the Riseup Labs Studio workspace agent (agent.rultest5.com) on the VPS.
# Run as root from an extracted, reviewed repository checkout/tarball:
#   sudo bash infra/agent-install.sh
# Installs only the agent service and /etc/rulstudio-agent/agent.env. It does
# NOT touch nginx or certificates; the cutover steps are commented at the end.
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
agent_root=/opt/rulstudio-agent
env_dir=/etc/rulstudio-agent
env_file="$env_dir/agent.env"
profile_dir=/opt/rulstudio-cindy/harness/runtime/.state/profile

[ -f "$repo/agent/server.py" ] || { echo "Missing $repo/agent/server.py; run from the repository." >&2; exit 1; }

install -d -m 0755 "$agent_root"
install -m 0644 "$repo/agent/server.py" "$agent_root/server.py.next"
mv -f "$agent_root/server.py.next" "$agent_root/server.py"

if ! id -u rulagent >/dev/null 2>&1; then
  useradd --system --home-dir "$agent_root" --no-create-home --shell /usr/sbin/nologin rulagent
fi

install -d -m 0750 -o root -g rulagent "$env_dir"

if [ ! -f "$env_file" ]; then
  umask 077
  tmp_env="$(mktemp "$env_dir/agent.env.XXXXXX")"
  trap 'rm -f "$tmp_env"' EXIT
  python3 -B - "$tmp_env" "$profile_dir" <<'PYTHON'
import json, os, re, secrets, sys
from pathlib import Path

out, profile = Path(sys.argv[1]), Path(sys.argv[2])

def valid(value, pattern, name):
    if not isinstance(value, str) or not re.fullmatch(pattern, value):
        raise SystemExit("Invalid value for " + name)
    return value

token = os.environ.get("AGENT_TOKEN", "").strip() or secrets.token_hex(32)
token = valid(token, r"[A-Za-z0-9._~+/=-]{16,200}", "AGENT_TOKEN")
base = os.environ.get("CINDY_HOST_URL", "").strip()
instance = os.environ.get("CINDY_HOST_INSTANCE", "").strip()
cindy_token = os.environ.get("CINDY_HOST_TOKEN", "").strip()
if not instance or not cindy_token or not base:
    endpoint = json.loads((profile / "host-endpoint.json").read_text(encoding="utf-8"))
    if not base:
        base = endpoint.get("baseUrl", "")
    if not instance:
        instance = endpoint.get("instanceId", "")
    if not cindy_token:
        cindy_token = (profile / "host-api-token").read_text(encoding="utf-8").strip()
base = valid(base, r"http://(?:127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?", "CINDY_HOST_URL")
instance = valid(instance, r"[A-Za-z0-9-]{4,80}", "CINDY_HOST_INSTANCE")
cindy_token = valid(cindy_token, r"[A-Za-z0-9._~+/=-]{8,200}", "CINDY_HOST_TOKEN")
lines = [
    "PORT=8461",
    "AGENT_TOKEN=" + token,
    "CINDY_HOST_URL=" + base,
    "CINDY_HOST_TOKEN=" + cindy_token,
    "CINDY_HOST_INSTANCE=" + instance,
]
out.write_text("\n".join(lines) + "\n", encoding="utf-8")
PYTHON
  install -m 0640 -o root -g rulagent "$tmp_env" "$env_file"
  rm -f "$tmp_env"
  trap - EXIT
  echo "Wrote $env_file (0640 root:rulagent)."
else
  chown root:rulagent "$env_file"
  chmod 0640 "$env_file"
  echo "Kept existing $env_file."
fi

install -m 0644 "$repo/infra/rulstudio-agent.service" /etc/systemd/system/rulstudio-agent.service
systemctl daemon-reload
systemctl enable --now rulstudio-agent
systemctl is-active rulstudio-agent

for attempt in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS http://127.0.0.1:8461/health | grep -q '"status":"ok"'; then
    echo "Health check passed on 127.0.0.1:8461."
    break
  fi
  if [ "$attempt" = 10 ]; then
    echo "Agent health check failed; inspect journalctl -u rulstudio-agent." >&2
    exit 1
  fi
  sleep 1
done

# --- Cutover to agent.rultest5.com / omnigent.rultest5.com (NOT run by this script) ---
# 1. Back up the current Omnigent vhost:
#      cp -a /etc/nginx/conf.d/agent.rultest5.com.conf /root/agent.rultest5.com.conf.bak
# 2. Create the ACME webroot for omnigent and issue its certificate:
#      install -d -m 0755 /var/www/omnigent.rultest5.com/acme
#      certbot certonly --webroot -w /var/www/omnigent.rultest5.com/acme -d omnigent.rultest5.com
#      # (or: certbot --nginx -d omnigent.rultest5.com --cert-name omnigent.rultest5.com)
#      # The agent.rultest5.com certificate already exists at /etc/letsencrypt/live/agent.rultest5.com/.
# 3. Install the new vhosts (order: omnigent first so the moved UI is reachable before
#    agent.rultest5.com is repointed):
#      install -m 0644 infra/omnigent.rultest5.com.conf /etc/nginx/conf.d/omnigent.rultest5.com.conf
#      nginx -t && systemctl reload nginx
#      curl -sS -o /dev/null -w '%{http_code}\n' https://omnigent.rultest5.com/login
#      install -m 0644 infra/agent.rultest5.com.conf /etc/nginx/conf.d/agent.rultest5.com.conf
#      nginx -t && systemctl reload nginx
# 4. Verify the new service and both hosts:
#      curl -fsS https://agent.rultest5.com/health
#      curl -sS -o /dev/null -w '%{http_code}\n' -X POST https://agent.rultest5.com/v1/prompt   # expect 401
#      curl -sS -o /dev/null -w '%{http_code}\n' https://omnigent.rultest5.com/login            # expect 200/302
# 5. Rollback if needed:
#      cp -a /root/agent.rultest5.com.conf.bak /etc/nginx/conf.d/agent.rultest5.com.conf
#      rm -f /etc/nginx/conf.d/omnigent.rultest5.com.conf
#      nginx -t && systemctl reload nginx
# 6. Provider token wiring: /etc/rulstudio-agent/agent.env holds AGENT_TOKEN; configure the
#    Studio backend with the same value as its agent bearer token (never print it in logs).
