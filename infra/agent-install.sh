#!/bin/bash
# Install the Nexora Studio workspace agent on the VPS (loopback 127.0.0.1:8461).
# Run as root from an extracted, reviewed repository checkout/tarball:
#   sudo bash infra/agent-install.sh
# Installs the agent service and /etc/nexora-agent/agent.env, then points the
# Studio backend (/etc/nexora/app.env) at the loopback agent with the same
# bearer token. It does NOT touch nginx or certificates: the Studio API calls the
# agent on the same host, so no public agent hostname is needed.
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
agent_root=/opt/nexora-agent
env_dir=/etc/nexora-agent
env_file="$env_dir/agent.env"
profile_dir=/opt/nexora-cindy/harness/runtime/.state/profile
studio_env=/etc/nexora/app.env
agent_url=http://127.0.0.1:8461

[ -f "$repo/agent/server.py" ] || { echo "Missing $repo/agent/server.py; run from the repository." >&2; exit 1; }

install -d -m 0755 "$agent_root"
install -m 0644 "$repo/agent/server.py" "$agent_root/server.py.next"
mv -f "$agent_root/server.py.next" "$agent_root/server.py"

if ! id -u nexoragent >/dev/null 2>&1; then
  useradd --system --home-dir "$agent_root" --no-create-home --shell /usr/sbin/nologin nexoragent
fi

install -d -m 0750 -o root -g nexoragent "$env_dir"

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
lines = ["PORT=8461", "AGENT_TOKEN=" + token]

# The private Cindy host is optional. Without it the "cindy" provider answers
# 503 and direct OpenAI/Anthropic/Google providers keep working.
base = os.environ.get("CINDY_HOST_URL", "").strip()
instance = os.environ.get("CINDY_HOST_INSTANCE", "").strip()
cindy_token = os.environ.get("CINDY_HOST_TOKEN", "").strip()
try:
    endpoint = json.loads((profile / "host-endpoint.json").read_text(encoding="utf-8"))
except (OSError, ValueError):
    endpoint = {}
if not isinstance(endpoint, dict):
    endpoint = {}
base = base or endpoint.get("baseUrl", "")
instance = instance or endpoint.get("instanceId", "")
if not cindy_token:
    try:
        cindy_token = (profile / "host-api-token").read_text(encoding="utf-8").strip()
    except OSError:
        cindy_token = ""
if base and instance and cindy_token:
    lines += [
        "CINDY_HOST_URL=" + valid(base, r"http://(?:127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?", "CINDY_HOST_URL"),
        "CINDY_HOST_TOKEN=" + valid(cindy_token, r"[A-Za-z0-9._~+/=-]{8,200}", "CINDY_HOST_TOKEN"),
        "CINDY_HOST_INSTANCE=" + valid(instance, r"[A-Za-z0-9-]{4,80}", "CINDY_HOST_INSTANCE"),
    ]
    print("Cindy host found; the cindy provider is enabled.")
else:
    print("No Cindy host found; only direct providers (OpenAI, Anthropic, Google) are available.")
out.write_text("\n".join(lines) + "\n", encoding="utf-8")
PYTHON
  install -m 0640 -o root -g nexoragent "$tmp_env" "$env_file"
  rm -f "$tmp_env"
  trap - EXIT
  echo "Wrote $env_file (0640 root:nexoragent)."
else
  chown root:nexoragent "$env_file"
  chmod 0640 "$env_file"
  echo "Kept existing $env_file."
fi

install -m 0644 "$repo/infra/nexora-agent.service" /etc/systemd/system/nexora-agent.service
systemctl daemon-reload
systemctl enable --now nexora-agent
systemctl restart nexora-agent
systemctl is-active nexora-agent

for attempt in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS http://127.0.0.1:8461/health | grep -q '"status":"ok"'; then
    echo "Health check passed on 127.0.0.1:8461."
    break
  fi
  if [ "$attempt" = 10 ]; then
    echo "Agent health check failed; inspect journalctl -u nexora-agent." >&2
    exit 1
  fi
  sleep 1
done

# Point the Studio backend at the loopback agent with the same bearer token.
# The token is copied file to file and never printed. Laravel reads app.env on
# each request (no config cache), so no PHP restart is needed.
if [ -f "$studio_env" ]; then
  python3 -B - "$env_file" "$studio_env" "$agent_url" <<'PYTHON'
import os, sys, tempfile
from pathlib import Path

agent_env, studio_env, url = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
token = next((line.split("=", 1)[1].strip() for line in agent_env.read_text(encoding="utf-8").splitlines()
              if line.startswith("AGENT_TOKEN=")), "")
if not token:
    raise SystemExit("AGENT_TOKEN missing from " + str(agent_env))
wanted = {"AGENT_URL": url, "AGENT_TOKEN": token}
lines, seen = [], set()
for line in studio_env.read_text(encoding="utf-8").splitlines():
    key = line.split("=", 1)[0].strip()
    if key in wanted:
        if key in seen:
            continue
        line = key + "=" + wanted[key]
        seen.add(key)
    lines.append(line)
lines += [key + "=" + value for key, value in wanted.items() if key not in seen]
stat = studio_env.stat()
fd, tmp = tempfile.mkstemp(dir=str(studio_env.parent), prefix=".app.env.")
try:
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        handle.write("\n".join(lines) + "\n")
    os.chmod(tmp, stat.st_mode & 0o777)
    os.chown(tmp, stat.st_uid, stat.st_gid)
    os.replace(tmp, studio_env)
except BaseException:
    os.unlink(tmp)
    raise
print("Studio backend points at " + url + " (AGENT_URL, AGENT_TOKEN in " + str(studio_env) + ").")
PYTHON
else
  echo "No $studio_env yet; set AGENT_URL=$agent_url and AGENT_TOKEN (from $env_file) in the Studio env."
fi
