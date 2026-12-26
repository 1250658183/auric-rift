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
  curl -m 5 -fsS "${1}health" | grep -q '"ok":true' || return 1
  for script in public/index.html public/game.js public/part-????????.js; do
    test -f "$script" || return 1
    expected=$(sha256sum "$script" | cut -d' ' -f1)
    actual=$(curl -m 6 -fsS "${1}${script#public/}" | sha256sum | cut -d' ' -f1)
    test "$expected" = "$actual" || return 1
  done
}
pick(){
  ln -s "$1" "$root/.candidate-$$"
  mv -Tf "$root/.candidate-$$" "$root/current"
}
if [ "${1:-}" = prepare ]; then
  if systemctl is-active -q "$unit" || ss -Hlnt "( sport = :$port )" | grep -q .; then
    echo 'The standby port is in use. Existing services unchanged.'
    exit 43
  fi
  # A page may have fetched its entry just before the switch and still
  # need the previous renderer. Retain exactly one generation of chunks.
  for part in $(grep -Eo 'part-[A-Z0-9]{8}\.js' "$old/public/game.js" | sort -u); do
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
  for i in $(seq 1 30); do
    sleep .4
    if curl -fsS -m 2 "${direct}health" 2>/dev/null; then
      check "$direct"
      echo " Staged $unit"
      exit 0
    fi
  done
  systemctl stop "$unit"
  exit 44
fi
test "${1:-}" = promote
test "$(which_port "$release")" = "$port"
test "$(systemctl show "$unit" -p WorkingDirectory --value)" = "$release"
check "$direct"
before=$(curl -fsS http://127.0.0.1/starfall/ | sha256sum)
curl -fsS http://127.0.0.1:8092/health
systemctl enable "$unit"
test "$(readlink -f "$root/current")" = "$old"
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
systemctl kill --kill-whom=main --signal=HUP starfall-web
systemctl disable "$unit"
echo 'Original route restored.'
exit 45
