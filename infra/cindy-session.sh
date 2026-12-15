#!/bin/bash
# Start only in the dedicated systemd service's private D-Bus session.
set -euo pipefail
umask 077
cd /opt/rulstudio-cindy
[[ "$(id -un)" = rulcindy && "$HOME" = /opt/rulstudio-cindy ]]
export XDG_RUNTIME_DIR=/run/rulstudio-cindy
export XDG_DATA_DIRS="$HOME/lib/usr/share:/usr/share"
gnome-keyring-daemon --unlock --components=secrets < "$CREDENTIALS_DIRECTORY/unlock" >/dev/null
gnome-keyring-daemon --start --components=secrets >/dev/null
attrs=(application Cindy xdg:schema chrome_libsecret_os_crypt_password_v2)
if ! secret-tool lookup "${attrs[@]}" >/dev/null; then
 [[ ! -f "$HOME/.local/share/studio-key-ready" ]] || { echo 'Existing key missing, refusing rotation'; exit 1; }
 openssl rand -base64 32 |tr -d '\n' |secret-tool store --label='Cindy Studio OS encryption' "${attrs[@]}"
fi
secret-tool lookup "${attrs[@]}" >/dev/null
touch "$HOME/.local/share/studio-key-ready"
echo 'Private Secret Service is available'
if [[ "${1:-serve}" = check ]]; then exit 0; fi
# Stash only the private bus address for administrative login through the same user session.
printf '%s' "$DBUS_SESSION_BUS_ADDRESS" >"$XDG_RUNTIME_DIR/session-bus"
exec /usr/bin/python3 harness/runtime/runtime.py serve
