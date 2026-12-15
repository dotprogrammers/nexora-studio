#!/bin/bash
# Dedicated account and privately extracted, signed distribution packages. No shared library upgrades.
set -euo pipefail
umask 077
home=/opt/rulstudio-cindy
if ! getent passwd rulcindy >/dev/null; then useradd --system --home-dir "$home" --no-create-home --shell /sbin/nologin rulcindy; fi
[[ "$(getent passwd rulcindy|cut -d: -f6)" = "$home" ]]
install -d -o root -g rulcindy -m 0750 "$home" "$home/lib" "$home/harness"
install -d -o rulcindy -g rulcindy -m 0700 "$home/.local" "$home/.config" "$home/.cache" "$home/harness/runtime/.state"
install -d -m 0700 /opt/rulstudio-deploy/packages
cd /opt/rulstudio-deploy/packages
dnf -qy --downloadonly --downloaddir="$PWD" --setopt=install_weak_deps=False install gnome-keyring libsecret dbus-daemon dbus-tools
for rpm in "$PWD"/*.rpm; do
 rpmkeys --checksig "$rpm" |grep -q 'digests signatures OK'
 (cd "$home/lib"; rpm2cpio "$rpm" | cpio -idm --quiet --no-absolute-filenames)
done
chmod -R g+rX "$home/lib"
chgrp -R rulcindy "$home/lib"
ls "$home"/lib/usr/bin/{dbus-run-session,dbus-daemon,gnome-keyring-daemon,secret-tool}
if [[ ! -f /etc/rulstudio/cindy-keyring.cred ]]; then
 openssl rand -base64 48 |tr -d '\n'|systemd-creds encrypt --name=unlock --with-key=host - /etc/rulstudio/cindy-keyring.cred
fi
chmod 600 /etc/rulstudio/cindy-keyring.cred
