#!/bin/sh
# Unpack each release to its own read-only runtime path before running this.
set -eu
cd "$(dirname "$0")/.."
release="$(pwd -P)"
root=/opt/auric-rift
case "$release" in "$root"/releases/*) ;; *) exit 41 ;; esac
active="$(readlink -f "$root/current" || true)"
if [ -L "$root/current" ] && [ "$active" != "$release" ]; then
  if ss -Hnt state established '( sport = :18430 )' | grep -q .; then
    echo 'Live connections, release unchanged'
    exit 43
  fi
fi
unit=/etc/systemd/system/auric-rift.service
if [ -e "$unit" ]; then cmp deploy/auric-rift.service "$unit"; else install -m644 deploy/auric-rift.service "$unit"; systemctl daemon-reload; fi
[ ! -e "$root/current" ] || [ -L "$root/current" ]
ln -s "$release" "$root/.pick-$$"
mv -Tf "$root/.pick-$$" "$root/current"
systemctl enable auric-rift
systemctl restart auric-rift
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  sleep .4
  if curl -fsS http://127.0.0.1:18430/rift/health; then
    echo ' Game ready'
    exit 0
  fi
done
if [ -d "$active" ] && [ "$active" != "$release" ]; then
  ln -s "$active" "$root/.undo-$$"
  mv -Tf "$root/.undo-$$" "$root/current"
  systemctl restart auric-rift
fi
echo 'Health check failed'
exit 45
