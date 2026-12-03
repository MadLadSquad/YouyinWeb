#!/usr/bin/env bash
# Rebuilds the two Twemoji fonts, both cut from Twemoji Mozilla:
#
#   assets/landing/fonts/twemoji-flags.woff2  the flags that data/landing/currencies.yaml
#     names, and twemoji-flags.txt beside it, the list of those flags that the
#     build checks the currencies against (assets/landing/css-templates/currency.css)
#   assets/landing/fonts/twemoji-emoji.woff2  the emoji of
#     layouts/_partials/landing/emoji.html, listed in `emoji` below: keep the two in
#     step
#
# Run it after adding a currency whose flag is not in that list yet, or an
# emoji. It is not part of the build, which stays Hugo only, and needs
# pyftsubset with WOFF2 support (the Python packages fonttools and brotli).
#
#   scripts/twemoji-fonts.sh path/to/TwemojiMozilla.ttf
#
# The font comes from https://github.com/mozilla/twemoji-colr/releases. Its
# licence is in static/landing/fonts/CC-BY-twemoji.txt.
set -euo pipefail

src=${1:?usage: scripts/twemoji-fonts.sh path/to/TwemojiMozilla.ttf}
cd "$(dirname "$0")/../.."
out=assets/landing/fonts/twemoji-flags

# ❤ (with the variation selector that asks for its emoji form), 💎 and 🔥.
emoji='U+2764,U+FE0F,U+1F48E,U+1F525'

flags=$(sed -n 's/^  flag: *\([a-z][a-z]\) *$/\1/p' data/landing/currencies.yaml | sort -u)
[ -n "$flags" ] || { echo "no flags found in data/landing/currencies.yaml" >&2; exit 1; }

# A flag is two regional indicator symbols, which sit 0x1F185 above the
# lower-case letters, and the font names its glyph after the pair.
indicator() { printf '%x' $(($(printf '%d' "'$1") + 0x1f185)); }
glyphs=
for flag in $flags; do
  glyphs="$glyphs,u$(indicator "${flag%?}")_$(indicator "${flag#?}")"
done

# The 26 indicators by code point and the flags by glyph. Without the layout
# closure only the ligatures that end in one of those glyphs are kept, rather
# than every flag the indicators can spell. An unknown region code stops here,
# as a missing glyph.
mkdir -p "$(dirname "$out")"
pyftsubset "$src" \
  --unicodes='U+1F1E6-1F1FF' \
  --glyphs="${glyphs#,}" \
  --no-layout-closure \
  --layout-features='*' \
  --no-hinting \
  --flavor=woff2 \
  --output-file="$out.woff2"

printf '%s\n' $flags > "$out.txt"
echo "$out.woff2: $(wc -l < "$out.txt") flags, $(wc -c < "$out.woff2") bytes"

pyftsubset "$src" \
  --unicodes="$emoji" \
  --no-layout-closure \
  --layout-features='*' \
  --no-hinting \
  --flavor=woff2 \
  --output-file=assets/landing/fonts/twemoji-emoji.woff2
echo "assets/landing/fonts/twemoji-emoji.woff2: $(wc -c < assets/landing/fonts/twemoji-emoji.woff2) bytes"
