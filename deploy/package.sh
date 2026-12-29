#!/bin/sh
# Run from a clean deployment-host checkout. Build only committed files.
set -eu
cd "$(dirname "$0")/.."
test -z "$(git status --porcelain)" || { echo 'Commit changes before packaging.' >&2; exit 1; }
commit=$(git rev-parse --verify HEAD)
version=$(node -p "require('./package.json').version")
case "$version" in ''|*[!a-zA-Z0-9.-]*) exit 1 ;; esac
root=/opt/auric-rift/releases
release="$root/v$version-$(printf %.7s "$commit")"
umask 022
mkdir "$release"
git archive --format=tar -o "$release/source.tar" "$commit"
cd "$release"
tar xf source.tar
rm source.tar
npm ci --offline --no-audit --no-fund
AURIC_COMMIT="$commit" npm run build
node deploy/check.mjs --local "$commit"
printf 'Packaged %s\n' "$release"
