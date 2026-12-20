#!/usr/bin/env python3
"""Generates build/assets.c + build/assets.h for MICRO MELTDOWN.

Everything here is original: the palette, the 5x7 pixel font, and the
chiptune soundtrack (written in a tiny MML-like notation below).
"""
import math, re, sys, os

OUT = sys.argv[1] if len(sys.argv) > 1 else "build"
os.makedirs(OUT, exist_ok=True)

# --------------------------------------------------------------- palette
PALETTE = [
    ("BLACK",   0x1a0f2e), ("WHITE",   0xffffff), ("RED",     0xff3b3b), ("DRED",    0xa01a2a),
    ("ORANGE",  0xff8c1a), ("YELLOW",  0xffe14d), ("GOLD",    0xe0a800), ("LIME",    0xa6f04a),
    ("GREEN",   0x3cc45a), ("DGREEN",  0x1f7a3a), ("TEAL",    0x1fc4b0), ("CYAN",    0x5ae8ff),
    ("SKY",     0x8fd3ff), ("BLUE",    0x3a6bff), ("NAVY",    0x1d2a7a), ("PURPLE",  0x9b4dff),
    ("DPURPLE", 0x5a1fa0), ("LPURPLE", 0xc9a0ff), ("MAGENTA", 0xff3df0), ("PINK",    0xff8ccf),
    ("LPINK",   0xffd0ea), ("BROWN",   0x8a4a1f), ("DBROWN",  0x4f2a10), ("TAN",     0xe8b27a),
    ("CREAM",   0xfff4d6), ("GRAY",    0x9a9aaa), ("DGRAY",   0x555566), ("LGRAY",   0xd4d4e0),
    ("SKIN",    0xffc896), ("SALMON",  0xff9e7a), ("MINT",    0xb8ffd6), ("LEMON",   0xfff9a8),
    ("TOAST1",  0xf5e6c0), ("TOAST2",  0xe8c27a), ("TOAST3",  0xc98a3a), ("TOAST4",  0x8a4f1a),
    ("TOAST5",  0x3a220e), ("SEA",     0x2a8ad8), ("SAND",    0xf0d890), ("OLIVE",   0x8a9a2a),
    # 40..47 rainbow (palette-cycled at runtime)
    ("RB0", 0xff3b3b), ("RB1", 0xff8c1a), ("RB2", 0xffe14d), ("RB3", 0x3cc45a),
    ("RB4", 0x5ae8ff), ("RB5", 0x3a6bff), ("RB6", 0x9b4dff), ("RB7", 0xff3df0),
    # 48..49 animated stripe pair (set per screen)
    ("ST0", 0x000000), ("ST1", 0x000000),
    ("DSKY",    0x4a7ad8), ("NIGHT",   0x14103a), ("DTEAL",   0x0f7a6e), ("PEACH",   0xffd8b0),
    ("DSAND",   0xc8a860), ("BRICK",   0xc0503a), ("DSEA",    0x16508a), ("STEEL",   0x7a88a8),
]
PAL_NAMES = [n for n, _ in PALETTE]

def bgr555(rgb):
    r, g, b = (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255
    return (r >> 3) | ((g >> 3) << 5) | ((b >> 3) << 10)

# --------------------------------------------------------------- font (5x7)
FONT_SRC = r"""
! ..#..|..#..|..#..|..#..|..#..|.....|..#..
" #.#..|#.#..|.....|.....|.....|.....|.....
# .#.#.|#####|.#.#.|.#.#.|#####|.#.#.|.....
$ .###.|#.#..|.###.|..#.#|.###.|..#..|.....
% ##..#|##.#.|..#..|.#...|#..##|...##|.....
& .##..|#..#.|.##..|#.#.#|#..#.|.##.#|.....
' ..#..|..#..|.....|.....|.....|.....|.....
( ...#.|..#..|.#...|.#...|.#...|..#..|...#.
) .#...|..#..|...#.|...#.|...#.|..#..|.#...
* .....|#.#.#|.###.|#####|.###.|#.#.#|.....
+ .....|..#..|..#..|#####|..#..|..#..|.....
, .....|.....|.....|.....|.##..|..#..|.#...
- .....|.....|.....|####.|.....|.....|.....
. .....|.....|.....|.....|.....|##...|##...
/ ....#|...#.|..#..|..#..|.#...|#....|.....
0 .###.|#..##|#.#.#|#.#.#|##..#|#...#|.###.
1 ..#..|.##..|#.#..|..#..|..#..|..#..|#####
2 .###.|#...#|....#|..##.|.#...|#....|#####
3 ####.|....#|....#|.###.|....#|....#|####.
4 ...#.|..##.|.#.#.|#..#.|#####|...#.|...#.
5 #####|#....|####.|....#|....#|#...#|.###.
6 ..##.|.#...|#....|####.|#...#|#...#|.###.
7 #####|....#|...#.|..#..|.#...|.#...|.#...
8 .###.|#...#|#...#|.###.|#...#|#...#|.###.
9 .###.|#...#|#...#|.####|....#|...#.|.##..
: .....|##...|##...|.....|##...|##...|.....
; .....|.##..|.##..|.....|.##..|..#..|.#...
< ...#.|..#..|.#...|#....|.#...|..#..|...#.
= .....|.....|#####|.....|#####|.....|.....
> .#...|..#..|...#.|....#|...#.|..#..|.#...
? .###.|#...#|...#.|..#..|..#..|.....|..#..
@ .###.|#...#|#.###|#.#.#|#.###|#....|.###.
A .###.|#...#|#...#|#####|#...#|#...#|#...#
B ####.|#...#|#...#|####.|#...#|#...#|####.
C .###.|#...#|#....|#....|#....|#...#|.###.
D ###..|#..#.|#...#|#...#|#...#|#..#.|###..
E #####|#....|#....|####.|#....|#....|#####
F #####|#....|#....|####.|#....|#....|#....
G .###.|#...#|#....|#.###|#...#|#...#|.####
H #...#|#...#|#...#|#####|#...#|#...#|#...#
I ###..|.#...|.#...|.#...|.#...|.#...|###..
J ..###|...#.|...#.|...#.|...#.|#..#.|.##..
K #...#|#..#.|#.#..|##...|#.#..|#..#.|#...#
L #....|#....|#....|#....|#....|#....|#####
M #...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#
N #...#|##..#|#.#.#|#..##|#...#|#...#|#...#
O .###.|#...#|#...#|#...#|#...#|#...#|.###.
P ####.|#...#|#...#|####.|#....|#....|#....
Q .###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#
R ####.|#...#|#...#|####.|#.#..|#..#.|#...#
S .####|#....|#....|.###.|....#|....#|####.
T #####|..#..|..#..|..#..|..#..|..#..|..#..
U #...#|#...#|#...#|#...#|#...#|#...#|.###.
V #...#|#...#|#...#|#...#|#...#|.#.#.|..#..
W #...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#
X #...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#
Y #...#|#...#|.#.#.|..#..|..#..|..#..|..#..
Z #####|....#|...#.|..#..|.#...|#....|#####
[ ###..|#....|#....|#....|#....|#....|###..
\ #....|.#...|..#..|..#..|...#.|....#|.....
] ###..|..#..|..#..|..#..|..#..|..#..|###..
^ ..#..|.#.#.|#...#|.....|.....|.....|.....
_ .....|.....|.....|.....|.....|.....|#####
` .#...|..#..|.....|.....|.....|.....|.....
{ ..#..|.###.|#.#.#|..#..|..#..|..#..|..#..
| ..#..|..#..|..#..|#.#.#|.###.|..#..|.....
} .....|..#..|.#...|#####|.#...|..#..|.....
~ .....|..#..|...#.|#####|...#.|..#..|.....
"""
# glyphs { | } ~ are repurposed as arrows: { = up, | = down, } = left, ~ = right

def build_font():
    glyphs = {}
    for line in FONT_SRC.strip("\n").split("\n"):
        ch = line[0]
        rows = line[2:].split("|")
        assert len(rows) == 7, (ch, rows)
        glyphs[ch] = rows
    out = []
    for code in range(32, 128):
        ch = chr(code)
        if ch == " " or ch not in glyphs:
            out.append([0] * 7 + [3])
            continue
        rows = glyphs[ch]
        bits = []
        maxc = 0
        for r in rows:
            assert len(r) == 5, (ch, r)
            v = 0
            for c, p in enumerate(r):
                if p == "#":
                    v |= 1 << (4 - c)
                    maxc = max(maxc, c + 1)
            bits.append(v)
        out.append(bits + [max(maxc, 1)])
    return out

# --------------------------------------------------------------- music
# Track order: 0 = lead (square ch2), 1 = harmony (square ch1, yields to sfx),
#              2 = bass (wave ch3), 3 = drums (noise ch4)
# Tick = 1/32 note. Notation: o<n> octave, < > octave down/up, l<n> default
# length, notes a-g (+/# sharp, - flat) with optional length + dots, r rest,
# v<n> volume, @<n> duty, y<n> envelope step, [ ... ]<n> repeat.
# Drums: k kick, s snare, h hat, x crash, o open hat, t tom.

SONGS = {
    # ---------------------------------------------------------- title theme
    "TITLE": dict(bpm=150, loop=True, tracks=[
        "v12 y3 @2 o5 l8 e g >c< g e g a g  a >c e c< a >c< b a  f a >c f e c< a f  g b >d g f d< b g "
        "e g >c< g e g a g  a >c e c< a >c e a  >f4 e d d4 c< b  >c4< g e c4 r4",
        "v6 y2 @1 o4 l4 r1 r1 r1 r1  r1 r1 r1 r1",
        "o3 l8 [c c >c< c]2 <[a a >a< a]2 [f f >f< f]2 [g g >g< g]2> "
        "[c c >c< c]2 <[a a >a< a]2 f f >f< f g g >g< g  >c4 < g4 c4 r4",
        "[k8 h8 s8 h8 k8 k8 s8 h8]7 k8 h8 s8 s16 s16 x4 r4",
    ]),
    # ---------------------------------------------------------- menu / channel surfing
    "MENU": dict(bpm=112, loop=True, tracks=[
        "v10 y4 @1 o5 l8 a r >c r e4 d c < b r g r b4 >d4 < a r f r a4 g f e r c r e4 g4",
        "",
        "o2 l4 [f >f< e >e< d >d< c >c<]2",
        "[k4 h8 h8 s4 h8 k8]4",
    ]),
    # ---------------------------------------------------------- intermission (4 beats)
    "INTER_WIN": dict(bpm=120, loop=False, tracks=[
        "v12 y2 @2 o5 l8 c e g >c< r a >c4<",
        "v8 y2 @2 o4 l8 e g >c e< r >c e4<",
        "o3 l8 c r g r a r >c4<",
        "k8 h8 s8 h8 k8 k8 s8 x8",
    ]),
    "INTER_LOSE": dict(bpm=120, loop=False, tracks=[
        "v12 y3 @3 o4 l8 e r d+ r d r c+4",
        "",
        "o2 l8 a r g+ r g r f+4",
        "k8 r8 s8 r8 k8 k8 s4",
    ]),
    "SPEEDUP": dict(bpm=120, loop=False, tracks=[
        "v12 y1 @2 o4 l16 c e g >c< d f a >d< e g b >e< g >c e g",
        "v7 y1 @1 o4 l8 r2 c e g >c",
        "o2 l8 c >c< d >d< e >e< g >g<",
        "k16 h16 h16 h16 s16 h16 h16 h16 k16 k16 s16 s16 s16 s16 x8",
    ]),
    "LEVELUP": dict(bpm=120, loop=False, tracks=[
        "v12 y1 @2 o5 l16 c c c c e e e e g g g g >c4",
        "",
        "o2 l8 c c e e g g >c4",
        "k8 s8 k8 s8 k16 s16 k16 s16 x4",
    ]),
    "BOSSINTRO": dict(bpm=120, loop=False, tracks=[
        "v13 y2 @3 o4 l8 c c r c d- c r < b",
        "",
        "o2 l8 c c r c d- c r < b",
        "k8 k8 x8 k8 k8 k8 x4",
    ]),
    # ---------------------------------------------------------- microgame loops (2 bars, 120 bpm)
    "MLOOP1": dict(bpm=120, loop=True, tracks=[
        "v10 y2 @2 o5 l8 a r e r >c< r b r a r f r e4 g+4",
        "",
        "o2 l8 a a >a< a g g >g< g f f >f< f e e >e< e",
        "[k8 h8 s8 h8]4",
    ]),
    "MLOOP2": dict(bpm=120, loop=True, tracks=[
        "v10 y2 @1 o5 l16 c8 r8 e-8 r c f8 r8 c4  g8 r8 f8 r e- c8 r8 r4",
        "",
        "o2 l8 c r >c< r e- r f f+ g r >g< r f r e- c",
        "[k8 h16 h16 s8 h8 k16 k16 h8 s8 h8]2",
    ]),
    "MLOOP3": dict(bpm=120, loop=True, tracks=[
        "v10 y3 @2 o5 l8 e r g r f+ r d+ r e r b r a4 g4",
        "",
        "o2 l8 e r e >e< e r e >e< c r c >c< b r b >b<",
        "[k8 h8 t8 h8 k8 s8 h8 h8]2",
    ]),
    "MLOOP4": dict(bpm=120, loop=True, tracks=[
        "v10 y2 @2 o5 l16 g g r g e8 c8 d d r d < b8 g8 > c c r c e8 g8 f8 e8 d8 < b8",
        "",
        "o3 l8 c g e g < g >d < b >d c g e g < g b >c4",
        "[k8 o8 s8 o8]4",
    ]),
    # ---------------------------------------------------------- boss loop (4 bars)
    "BOSS": dict(bpm=150, loop=True, tracks=[
        "v12 y2 @2 o5 l8 a4 >c< b a e a b >c4< b a f4 a4 g4 b >d c< b a g g+4 b4 e4 g+4",
        "v6 y3 @1 o4 l4 e e e e c c c c d d d d < b b b b >",
        "o2 l8 [a a >a< a]2 [f f >f< f]2 [g g >g< g]2 [e e >e< e]2",
        "[k8 h8 s8 h8 k8 h8 s8 s16 s16]4",
    ]),
    # ---------------------------------------------------------- DJ Socks boss song (8 bars, 120 bpm)
    "SOCKHOP": dict(bpm=120, loop=True, tracks=[
        "v11 y2 @1 o5 l8 c r c e- r f r g  b- r g r f e- c r  c r c e- r f r g  >c4< b- g f4 e-4 "
        "f r f a- r b- r >c< e- r f r g4 r4  c r c e- r f r g  >c4< b- g >c2<",
        "",
        "o2 l8 c >c< r c b- >b-< r b-  f >f< r f g >g< r g "
        "c >c< r c b- >b-< r b-  f >f< r f g >g< g g "
        "f >f< r f a- >a-< r a-  c >c< r c g >g< r g "
        "c >c< r c b- >b-< r b-  c >c< g g c4 r4",
        "[k8 h8 s8 h8 k8 k8 s8 h8]7 k8 h8 s8 h8 s8 s8 x4",
    ]),
    # ---------------------------------------------------------- results
    "CLEAR": dict(bpm=132, loop=False, tracks=[
        "v13 y2 @2 o5 l8 c e g >c4< g >c4 d e d c e2",
        "v8 y2 @2 o4 l8 e g >c e4 c e4 f g f e g2",
        "o3 l8 c r g r c r g r g r g r >c2<",
        "k8 h8 s8 h8 k8 h8 s8 h8 k8 s8 k8 s8 x2",
    ]),
    "GAMEOVER": dict(bpm=96, loop=False, tracks=[
        "v12 y3 @3 o5 l4 c < g e c d c+ c2.",
        "",
        "o2 l4 c < g e c f+ g c2.",
        "k4 r4 k4 r4 s4 s4 x2.",
    ]),
}

DRUM = {"k": 1, "s": 2, "h": 3, "x": 4, "o": 5, "t": 6}
NOTE = {"c": 0, "d": 2, "e": 4, "f": 5, "g": 7, "a": 9, "b": 11}

def expand(s):
    while True:
        n = re.sub(r"\[([^\[\]]*)\](\d*)", lambda m: (m.group(1) + " ") * int(m.group(2) or 1), s)
        if n == s:
            return s
        s = n

def length_ticks(num, dots, default):
    if num:
        t = 32.0 / int(num)
    else:
        t = default
    if dots:
        add = t
        for _ in dots:
            add /= 2
            t += add
    return int(round(t))

def parse(track, name, idx):
    s = expand(track.lower())
    toks = re.findall(r"[a-g][+#-]?\d*\.*|r\d*\.*|[kshxot]\d*\.*|o\d|l\d+\.*|v\d+|@\d|y\d|<|>", s)
    octave, deflen = 4, 8.0
    ev, total = [], 0
    drum = idx == 3
    for t in toks:
        c = t[0]
        if drum and c in DRUM:
            m = re.match(r"[a-z](\d*)(\.*)", t)
            n = length_ticks(m.group(1), m.group(2), deflen)
            ev.append(("hit", DRUM[c], n)); total += n
        elif c == "o" and not drum:
            octave = int(t[1:])
        elif c == "l":
            m = re.match(r"l(\d+)(\.*)", t)
            deflen = length_ticks(m.group(1), m.group(2), deflen)
        elif c == "v":
            ev.append(("vol", int(t[1:])))
        elif c == "@":
            ev.append(("duty", int(t[1:])))
        elif c == "y":
            ev.append(("env", int(t[1:])))
        elif c == "<":
            octave -= 1
        elif c == ">":
            octave += 1
        elif c == "r":
            m = re.match(r"r(\d*)(\.*)", t)
            n = length_ticks(m.group(1), m.group(2), deflen)
            ev.append(("rest", n)); total += n
        elif c in NOTE:
            m = re.match(r"([a-g])([+#-]?)(\d*)(\.*)", t)
            semi = NOTE[m.group(1)] + {"+": 1, "#": 1, "-": -1, "": 0}[m.group(2)]
            n = length_ticks(m.group(3), m.group(4), deflen)
            midi = 12 * (octave + 1) + semi
            ev.append(("note", midi, n)); total += n
        else:
            raise SystemExit(f"bad token {t!r} in {name}")
    return ev, total

def encode(ev):
    out = []
    for e in ev:
        if e[0] in ("note", "hit", "rest"):
            v = 0 if e[0] == "rest" else e[1]
            n = e[-1]
            while n > 0:
                k = min(n, 255)
                out += [v, k]
                v = 0
                n -= k
        elif e[0] == "vol":
            out += [0xF0, e[1]]
        elif e[0] == "duty":
            out += [0xF1, e[1]]
        elif e[0] == "env":
            out += [0xF2, e[1]]
    out += [0xFF, 0xFF]
    return out

def main():
    c, h = [], []
    h.append("// generated by tools/gen_assets.py - do not edit\n#ifndef ASSETS_H\n#define ASSETS_H\n#include \"gba.h\"\n")
    c.append("// generated by tools/gen_assets.py - do not edit\n#include \"assets.h\"\n")
    # palette
    for i, n in enumerate(PAL_NAMES):
        h.append(f"#define C_{n} {i}")
    h.append(f"#define PAL_COUNT {len(PALETTE)}")
    h.append("extern const u16 PALETTE[PAL_COUNT];")
    c.append("const u16 PALETTE[PAL_COUNT] = {" + ",".join(f"0x{bgr555(v):04X}" for _, v in PALETTE) + "};")
    # font
    font = build_font()
    h.append("extern const u8 FONT[96*8];")
    c.append("const u8 FONT[96*8] = {" + ",".join(str(b) for g in font for b in g) + "};")
    # sine (256 steps per turn, 256 = 1.0)
    h.append("extern const s16 SINE[256];")
    c.append("const s16 SINE[256] = {" + ",".join(str(int(round(math.sin(i * math.pi / 128) * 256))) for i in range(256)) + "};")
    # atan-ish helper table: atan(i/64) for i in 0..64 in 256-step turns
    h.append("extern const u8 ATAN_T[65];")
    c.append("const u8 ATAN_T[65] = {" + ",".join(str(int(round(math.atan(i / 64) * 128 / math.pi))) for i in range(65)) + "};")
    # notes
    sq, wv = [], []
    for m in range(128):
        f = 440.0 * 2 ** ((m - 69) / 12)
        sq.append(max(0, min(2047, int(round(2048 - 131072 / f)))))
        wv.append(max(0, min(2047, int(round(2048 - 65536 / f)))))
    h.append("extern const u16 NOTE_SQ[128];\nextern const u16 NOTE_WAVE[128];")
    c.append("const u16 NOTE_SQ[128] = {" + ",".join(map(str, sq)) + "};")
    c.append("const u16 NOTE_WAVE[128] = {" + ",".join(map(str, wv)) + "};")
    # songs
    h.append("typedef struct { const u8 *trk[4]; u16 tick; u8 loop; u8 beats; } Song;")
    for name, sd in SONGS.items():
        lens = []
        for i, tr in enumerate(sd["tracks"]):
            if not tr.strip():
                continue
            ev, total = parse(tr, name, i)
            lens.append(total)
            c.append(f"static const u8 S_{name}_{i}[] = {{" + ",".join(map(str, encode(ev))) + "};")
        if len(set(lens)) != 1:
            print(f"warning: song {name} track lengths differ: {lens}", file=sys.stderr)
        tick = int(round(256 * 450 / sd["bpm"]))
        trk = ",".join(f"S_{name}_{i}" if sd["tracks"][i].strip() else "0" for i in range(4))
        beats = max(lens) // 8
        h.append(f"extern const Song SONG_{name};")
        c.append(f"const Song SONG_{name} = {{{{{trk}}}, {tick}, {1 if sd['loop'] else 0}, {beats}}};")
    h.append("\n#endif")
    open(os.path.join(OUT, "assets.h"), "w").write("\n".join(h) + "\n")
    open(os.path.join(OUT, "assets.c"), "w").write("\n".join(c) + "\n")

main()
