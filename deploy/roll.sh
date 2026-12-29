#!/bin/sh
# Run the new service on loopback and validate its responses before a graceful
# route change. Nginx workers keep established game sockets on their old target.
set -eu
cd "$(dirname "$0")/.."
release=$(pwd -P)
root=/opt/auric-rift
site=/opt/starfall-survivors
case "$release" in "$root"/releases/*) ;; *) exit 41 ;; esac
test -L "$root/current"
old=$(readlink -f "$root/current")
test "$old" != "$release"
grep -q 'include /opt/auric-rift/current/deploy/route.conf;' "$site/nginx.conf"
route=deploy/route.conf
which_port(){
  sed -n 's/.*proxy_pass http:\/\/127.0.0.1:\([0-9]*\);/\1/p' "$1/deploy/route.conf"
}
previous=$(which_port "$old")
case "$previous" in
  18430) oldunit=auric-rift; port=18431 ;;
  18431) oldunit=auric-rift-18431; port=18432 ;;
  18432) oldunit=auric-rift-18432; port=18431 ;;
  *) exit 42 ;;
esac
unit=auric-rift-$port
direct=http://127.0.0.1:$port/rift/
check(){
  node deploy/check.mjs "$1"
}
stop_candidate(){
  test "$(systemctl show "$unit" -p WorkingDirectory --value)" = "$release" || return 0
  if ! ss -Hnt state established "( sport = :$port )" | grep -q .; then
    systemctl stop "$unit"
  fi
}
pick(){
  ln -s "$1" "$root/.candidate-$$"
  mv -Tf "$root/.candidate-$$" "$root/current"
}
if [ "${1:-}" = prepare ]; then
  node deploy/check.mjs --local
  if systemctl is-active -q "$unit" || ss -Hlnt "( sport = :$port )" | grep -q .; then
    echo 'The standby port is in use. Existing services unchanged.'
    exit 43
  fi
  # A page may have fetched its entry just before the switch and still
  # need the previous renderer. Retain exactly one generation of chunks.
  previousParts=$(node deploy/chunks.mjs "$old/public")
  for part in $previousParts; do
    if test -e "public/$part"; then
      cmp "$old/public/$part" "public/$part"
    else
      install -m644 "$old/public/$part" "public/$part"
    fi
  done
  sed "s|^WorkingDirectory=.*|WorkingDirectory=$release|;s/PORT=18430 /PORT=$port /" deploy/auric-rift.service > "deploy/$unit.service"
  test "$(grep -c "PORT=$port " "deploy/$unit.service")" = 1
  install -m644 "deploy/$unit.service" "/etc/systemd/system/$unit.service"
  sed "s/127.0.0.1:18430;/127.0.0.1:$port;/" "$route" > "$route.new"
  mv "$route.new" "$route"
  test "$(which_port "$release")" = "$port"
  systemctl daemon-reload
  systemctl start "$unit"
  for i in $(seq 1 90); do
    sleep .4
    if curl -fsS -m 2 "${direct}health" 2>/dev/null; then
      if ! check "$direct"; then stop_candidate; exit 44; fi
      echo " Staged $unit"
      exit 0
    fi
  done
  stop_candidate
  exit 44
fi
test "${1:-}" = promote
test "$(which_port "$release")" = "$port"
test "$(systemctl show "$unit" -p WorkingDirectory --value)" = "$release"
if ! check "$direct"; then stop_candidate; exit 44; fi
before=$(curl -fsS http://127.0.0.1/starfall/ | sha256sum)
curl -fsS http://127.0.0.1:8092/health
test "$(readlink -f "$root/current")" = "$old"
systemctl enable "$unit"
pick "$release"
if /usr/bin/nginx -e stderr -t -p "$site/" -c "$site/nginx.conf" && systemctl kill --kill-whom=main --signal=HUP starfall-web; then
  sleep 1
  if check http://127.0.0.1/rift/ && [ "$before" = "$(curl -fsS http://127.0.0.1/starfall/ | sha256sum)" ] && curl -fsS http://127.0.0.1:8092/health; then
    echo " Active $unit at $release"
    systemctl disable "$oldunit"
    if ss -Hnt state established "( sport = :$previous )" | grep -q .; then
      echo "Existing connections remain on $oldunit"
    else
      systemctl stop "$oldunit"
    fi
    exit 0
  fi
fi
pick "$old"
/usr/bin/nginx -e stderr -t -p "$site/" -c "$site/nginx.conf"
systemctl kill --kill-whom=main --signal=HUP starfall-web
sleep 1
curl -m 5 -fsS http://127.0.0.1/rift/health | grep -q '"ok":true'
curl -m 5 -fsS http://127.0.0.1/rift/version.json | cmp - "$old/public/version.json"
systemctl disable "$unit"
stop_candidate
echo 'Original route restored.'
exit 45
