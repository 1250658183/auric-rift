#!/bin/sh
# Add exactly one route include, with no changes to the previous application.
set -eu
root=/opt/auric-rift
site=/opt/starfall-survivors
cfg=$site/nginx.conf
old=$root/before-route.conf
expected=33d95c49874f069d5f53f565a10b4539650c038a5f81e7906ff80c29d7a86ab2
test -r "$root/current/deploy/route.conf"
curl -fsS http://127.0.0.1:18430/rift/health
if grep -q 'include /opt/auric-rift/current/deploy/route.conf;' "$cfg"; then exit 0; fi
echo "$expected  $cfg" | sha256sum -c -
if [ -f "$old" ]; then cmp "$cfg" "$old"; else cp -p "$cfg" "$old"; fi
before=$(curl -fsS http://127.0.0.1/starfall/ | sha256sum)
awk '/location = \/ \{/ {print "        include /opt/auric-rift/current/deploy/route.conf;"} {print}' "$old" > "$root/with-route.conf"
test "$(grep -c 'include /opt/auric-rift/current/deploy/route.conf;' "$root/with-route.conf")" = 1
/usr/bin/nginx -e stderr -t -p "$site/" -c "$root/with-route.conf"
switch(){
  install -m644 "$1" "$site/.gateway-$$"
  mv -T "$site/.gateway-$$" "$cfg"
  systemctl kill --kill-whom=main --signal=HUP starfall-web
}
cmp "$cfg" "$old"
switch "$root/with-route.conf"
sleep 1
if curl -fsS http://127.0.0.1/rift/health && [ "$before" = "$(curl -fsS http://127.0.0.1/starfall/ | sha256sum)" ] && curl -fsS http://127.0.0.1:8092/health; then
  echo ' Route and previous games verified.'
else
  cmp "$cfg" "$root/with-route.conf"
  switch "$old"
  exit 49
fi
