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
  18432|18433) oldunit=auric-rift-$previous; port=18431 ;;
  *) exit 42 ;;
esac
# Keep the usual pair. To use a third slot, pass AURIC_STANDBY_PORT=18433
# explicitly for both prepare and promote. Never inherit the game's PORT.
port=${AURIC_STANDBY_PORT-$port}
case "$port" in 18431|18432|18433) ;; *) exit 42 ;; esac
test "$port" != "$previous" || exit 42
unit=auric-rift-$port
units=/etc/systemd/system
direct=http://127.0.0.1:$port/rift/
check(){
  node deploy/check.mjs "$1"
}
render_unit(){
  sed "s|^WorkingDirectory=.*|WorkingDirectory=$1|;s/PORT=18430 /PORT=$2 /" deploy/auric-rift.service
}
# A free TCP port does not imply ownership of an inactive unit with that name.
managed(){
  file=$units/$1.service
  test -f "$file" && test ! -L "$file" || return 1
  fragment=$(systemctl show "$1" -p FragmentPath --value) || return 1
  extras=$(systemctl show "$1" -p DropInPaths --value) || return 1
  work=$(systemctl show "$1" -p WorkingDirectory --value) || return 1
  test "$fragment" = "$file" && test -z "$extras" && test "$work" = "${3:-$work}" || return 1
  case "$work" in "$root"/releases/*|"$root"/current) ;; *) return 1 ;; esac
  render_unit "$work" "$2" | cmp -s - "$file"
}
# Never treat an ss error as proof that a port is idle.
idle(){
  connections=$(ss -Hnt state established "( sport = :$1 )") && test -z "$connections"
}
available(){
  listeners=$(ss -Hlnt "( sport = :$port )") && test -z "$listeners" && idle "$port" || return 1
  state=$(systemctl show "$unit" -p LoadState --value) || return 1
  case "$state" in
    not-found) test ! -e "$units/$unit.service" && test ! -L "$units/$unit.service" ;;
    loaded)
      active=$(systemctl show "$unit" -p ActiveState --value) || return 1
      case "$active" in inactive|failed) managed "$unit" "$port" ;; *) return 1 ;; esac ;;
    *) return 1 ;;
  esac
}
stop_candidate(){
  if managed "$unit" "$port" "$release" && idle "$port"; then
    systemctl stop "$unit"
  fi
}
pick(){
  ln -s "$1" "$root/.candidate-$$"
  mv -Tf "$root/.candidate-$$" "$root/current"
}
if [ "${1:-}" = prepare ]; then
  case "$(which_port "$release")" in 18430|"$port") ;; *) exit 42 ;; esac
  node deploy/check.mjs --local
  if ! available; then
    echo 'Standby port or unit unavailable. Existing services unchanged.'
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
  render_unit "$release" "$port" > "deploy/$unit.service"
  test "$(grep -c "PORT=$port " "deploy/$unit.service")" = 1
  test "$(readlink -f "$root/current")" = "$old" && available || exit 43
  install -m644 "deploy/$unit.service" "$units/$unit.service"
  sed "s/127.0.0.1:18430;/127.0.0.1:$port;/" "$route" > "$route.new"
  mv "$route.new" "$route"
  test "$(which_port "$release")" = "$port"
  systemctl daemon-reload
  managed "$unit" "$port" "$release" || exit 43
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
managed "$unit" "$port" "$release" || exit 43
systemctl is-active -q "$unit"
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
    oldwork=$old
    if [ "$previous" = 18430 ]; then oldwork=$root/current; fi
    if managed "$oldunit" "$previous" "$oldwork"; then
      systemctl disable "$oldunit"
      if idle "$previous"; then systemctl stop "$oldunit"
      else echo "Retaining $oldunit for existing or unknown connections"; fi
    else
      echo "Unrecognized $oldunit retained"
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
if managed "$unit" "$port" "$release"; then systemctl disable "$unit"; fi
stop_candidate
echo 'Original route restored.'
exit 45
