#!/bin/bash
# A dedicated D-Bus socket lives in the Host unit's private temporary mount.
set -euo pipefail
pid=$(systemctl show -p MainPID --value rulstudio-cindy.service)
[[ "$pid" =~ ^[1-9][0-9]*$ ]]
case "${1:-status}" in
 status|models|login) exec nsenter --target "$pid" --mount -- runuser -u rulcindy -- /bin/bash /opt/rulstudio-cindy/infra/cindy-account.sh "${1:-status}" ;;
 *) exit 2 ;;
esac
