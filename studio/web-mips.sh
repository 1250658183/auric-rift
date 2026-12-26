#!/bin/sh
# Low-bandwidth WebP levels for the game's own original textures.
# Export the same source art at a smaller display density for cold starts.
set -eu
cd "$(dirname "$0")/.."
web_level() {
  cwebp -quiet -m 6 -q "$3" -resize "$2" 0 "studio/$1.png" -o "media/$1-start.webp"
}
web_level title 320 54
web_level squad 384 68
web_level stone 256 64
web_level metal 256 66
web_level sky 512 60
