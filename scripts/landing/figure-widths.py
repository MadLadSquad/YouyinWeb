#!/usr/bin/env python3
"""Prints the advance-width table of layouts/_partials/landing/func/figure-width.html.

The pricing cards set their headline price in Ubuntu 700, and the build sizes
it to fit its card from the width of the widest price (see
assets/landing/css-templates/currency.css). Hugo cannot measure text, so the widths
come from the font file: each glyph's advance in its `hmtx` table over the
font's units per em.

Run it by hand after changing the price font or its weight, and paste the
output over the table in figure-width.html. It is not part of the build and
needs fonttools and brotli:

    python3 scripts/figure-widths.py path/to/ubuntu-latin-700-normal.woff2

The file is the one assets/landing/css-templates/fonts.css fetches, from
https://cdn.jsdelivr.net/npm/@fontsource/ubuntu@5.3.0/files/.
"""

import json
import sys

from fontTools.ttLib import TTFont

# What a price is made of: digits, separators and the letters and signs of a
# currency `prefix` in data/landing/currencies.yaml.
CHARS = "0123456789,.  -$£¥€" + "ABCDEFGHIJKLMNOPQRSTUVWXYZ" + "abcdefghijklmnopqrstuvwxyz"


def main():
    if len(sys.argv) != 2:
        sys.exit("usage: scripts/figure-widths.py path/to/font.woff2")
    font = TTFont(sys.argv[1])
    upm = font["head"].unitsPerEm
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]
    entries = []
    for char in CHARS:
        glyph = cmap.get(ord(char))
        if glyph is None:
            sys.exit(f"the font has no glyph for {char!r}")
        width = hmtx[glyph][0] / upm
        entries.append(f"{json.dumps(char, ensure_ascii=False)}: {round(width, 4)}")
    # Ten to a line, as the table is laid out in the template.
    for i in range(0, len(entries), 10):
        print("  " + ", ".join(entries[i:i + 10]) + ("," if i + 10 < len(entries) else ""))


if __name__ == "__main__":
    main()
