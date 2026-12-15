#!/bin/bash
# Invoke on the server as the dedicated Host user, in its existing keyring session.
set -euo pipefail
[[ "$(id -un)" = rulcindy ]]
cd /opt/rulstudio-cindy
export HOME=$PWD XDG_RUNTIME_DIR=/run/rulstudio-cindy
export PATH="$HOME/lib/usr/bin:/usr/local/bin:/usr/bin:/bin"
export LD_LIBRARY_PATH="$HOME/lib/usr/lib64"
export DBUS_SESSION_BUS_ADDRESS="$(cat "$XDG_RUNTIME_DIR/session-bus")"
secret-tool lookup application Cindy xdg:schema chrome_libsecret_os_crypt_password_v2 >/dev/null
case "${1:-status}" in
 status) python3 harness/runtime/runtime.py status |python3 -c 'import json,sys; d=json.load(sys.stdin);print({k:d.get(k) for k in ["running","authenticated","credentialStoreUnavailable"]},(d.get("runtime") or {}).get("state"))' ;;
 login) exec python3 harness/runtime/runtime.py login ;;
 models) export CINDY_HOST_DATA_DIR="$PWD/harness/runtime/.state/profile";exec python3 harness/runtime/examples/first_reply.py --list-models ;;
 *) exit 2 ;;
esac
