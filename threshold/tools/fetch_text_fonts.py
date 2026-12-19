#!/usr/bin/env python3
"""Download the fonts offered for text on the door, as TrueType files.

Usage:
    python3 -I tools/fetch_text_fonts.py web/fonts/text

The app turns text into outlines with opentype.js, which reads TrueType
but not woff2, so this asks Google Fonts for .ttf files. Each file is saved
as <id>.ttf, where <id> matches the font list in web/data.js (T.FONTS).
All of these families are licensed under the SIL Open Font License 1.1
(see web/fonts/OFL.txt).
"""
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

# id in T.FONTS -> Google Fonts family spec
FAMILIES = {
    "cinzel": "Cinzel:wght@600",
    "cinzeldeco": "Cinzel Decorative:wght@700",
    "fraktur": "UnifrakturMaguntia",
    "fell": "IM Fell English",
    "uncial": "Uncial Antiqua",
    "metamorphous": "Metamorphous",
    "almendra": "Almendra",
    "vibes": "Great Vibes",
    "yatra": "Yatra One",
    "tiro": "Tiro Devanagari Sanskrit",
}
# An old user agent makes Google Fonts serve one whole .ttf per family.
UA = "Mozilla/4.0"
TTF_MAGIC = (b"\x00\x01\x00\x00", b"true", b"OTTO")


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return resp.read()


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for fid, spec in FAMILIES.items():
        css = get("https://fonts.googleapis.com/css2?family=" + urllib.parse.quote(spec, safe=":@;")).decode("utf-8")
        urls = re.findall(r"url\((https://fonts\.gstatic\.com/[^)]+\.ttf)\)", css)
        if len(urls) != 1:
            sys.exit(f"{spec}: expected one .ttf, found {len(urls)}")
        data = get(urls[0])
        if not data.startswith(TTF_MAGIC):
            sys.exit(f"{urls[0]} is not a TrueType file")
        (out / f"{fid}.ttf").write_bytes(data)
        print(f"{fid}.ttf  {len(data) // 1024} KB  ({spec})")


if __name__ == "__main__":
    main()
