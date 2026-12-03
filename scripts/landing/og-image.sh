#!/usr/bin/env bash
# Renders the share image, assets/landing/images/og.png (1200×630, the og:image and
# twitter:image of every page, see layouts/_partials/landing/head.html), from
# scripts/og-image.html with headless Chrome.
#
# Run it by hand after changing that page or the product's name or headline,
# and commit the PNG. It is not part of the build, which stays Hugo only.
#
#   scripts/og-image.sh [path/to/chrome]
#
# The page is set in Ubuntu, which is not in the repository: the build fetches
# it (data/landing/font.yaml). So this builds the site first and copies the page and
# the two font files it uses into a folder of their own.
#
# Without an argument it uses Google Chrome from /Applications (macOS), or
# google-chrome / chromium from the PATH.
set -euo pipefail

cd "$(dirname "$0")/../.."
chrome=${1:-}
if [ -z "$chrome" ]; then
  for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" google-chrome chromium; do
    if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then chrome=$c; break; fi
  done
fi
[ -n "$chrome" ] || { echo "no Chrome found: pass its path" >&2; exit 1; }

./build.sh >/dev/null

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp scripts/landing/og-image.html "$work/index.html"
for weight in 400 700; do
  font=$(ls public/landing/fonts/ubuntu-latin-$weight-normal.*.woff2 | head -n 1)
  cp "$font" "$work/ubuntu-$weight.woff2"
done
mkdir -p assets/landing/images

# The page loads its fonts over file://, which Chrome only allows with
# --allow-file-access-from-files.
"$chrome" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
  --allow-file-access-from-files --user-data-dir="$work/profile" \
  --window-size=1200,630 --virtual-time-budget=2000 \
  --screenshot="$PWD/assets/landing/images/og.png" "file://$work/index.html" 2>/dev/null

echo "wrote assets/landing/images/og.png"
