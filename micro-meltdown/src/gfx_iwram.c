// Hot drawing routines. This file is compiled as ARM code and placed in IWRAM.
#include "gba.h"
#include "gfx.h"

// Stores n8 blocks of 8 words with stmia (about 2.6 cycles/word into VRAM, vs 4+ for single stores).
// Returns the advanced pointer. Only worth the call for long runs.
__attribute__((naked, noinline)) static u32 *fill8(u32 *w, u32 cc, u32 n8) {
    asm volatile(
        "push {r4-r8}\n\t"
        "mov r3, r1\n\tmov r4, r1\n\tmov r5, r1\n\tmov r6, r1\n\t"
        "mov r7, r1\n\tmov r8, r1\n\tmov r12, r1\n"
        "1:\n\tstmia r0!, {r1, r3-r8, r12}\n\tsubs r2, r2, #1\n\tbne 1b\n\t"
        "pop {r4-r8}\n\tbx lr");
}

static inline void span(int x0, int x1, int y, u32 c) {
    u8 *row = (u8 *)g_back + y * 240;
    int x = x0, end = x1 + 1;
    if (x & 1) {
        volatile u16 *p = (volatile u16 *)(row + x - 1);
        *p = (*p & 0x00FF) | (c << 8);
        x++;
    }
    u32 cc = c | (c << 8);
    cc |= cc << 16;
    if ((x & 2) && x + 2 <= end) { *(volatile u16 *)(row + x) = cc; x += 2; }
    u32 *w = (u32 *)(row + x);
    int n = (end - x) >> 2;
    x += n << 2;
    if (n >= 16) { w = fill8(w, cc, (u32)n >> 3); n &= 7; }
    while (n >= 4) { w[0] = cc; w[1] = cc; w[2] = cc; w[3] = cc; w += 4; n -= 4; }
    while (n--) *w++ = cc;
    if (x + 2 <= end) { *(volatile u16 *)(row + x) = cc; x += 2; }
    if (x < end) {
        volatile u16 *p = (volatile u16 *)(row + x);
        *p = (*p & 0xFF00) | c;
    }
}

void hspan(int x0, int x1, int y, int c) {
    if ((unsigned)y >= 160) return;
    if (x0 > x1) { int t = x0; x0 = x1; x1 = t; }
    if (x0 < 0) x0 = 0;
    if (x1 > 239) x1 = 239;
    if (x0 > x1) return;
    span(x0, x1, y, c & 255);
}

void fill_rect(int x, int y, int w, int h, int c) {
    int x1 = x + w - 1, y1 = y + h - 1;
    if (x < 0) x = 0;
    if (y < 0) y = 0;
    if (x1 > 239) x1 = 239;
    if (y1 > 159) y1 = 159;
    if (x > x1 || y > y1) return;
    for (; y <= y1; y++) span(x, x1, y, c & 255);
}

void plot(int x, int y, int c) {
    if ((unsigned)x >= 240 || (unsigned)y >= 160) return;
    volatile u16 *p = (volatile u16 *)((u8 *)g_back + y * 240 + (x & ~1));
    if (x & 1) *p = (*p & 0x00FF) | ((c & 255) << 8);
    else       *p = (*p & 0xFF00) | (c & 255);
}

u32 isqrt(u32 n) {
    u32 r = 0, b = 1u << 30;
    while (b > n) b >>= 2;
    while (b) {
        if (n >= r + b) { n -= r + b; r = (r >> 1) + b; }
        else r >>= 1;
        b >>= 2;
    }
    return r;
}

// CIRC[i] = 256 * sqrt(1 - (i/256)^2), RECIP[n] = 65536 / n; both filled by gfx_init, kept in IWRAM.
u16 CIRC[257];
u32 RECIP[512];

// (a << 16) / n for n > 0, without a slow software divide when n is small.
static inline int div16(int a, int n) { return n < 512 ? a * (int)RECIP[n] : (a << 16) / n; }

void fill_ellipse(int cx, int cy, int rx, int ry, int c) {
    if (rx < 0 || ry < 0) return;
    if (cx + rx < 0 || cx - rx > 239 || cy + ry < 0 || cy - ry > 159) return;
    if (ry == 0) { hspan(cx - rx, cx + rx, cy, c); return; }
    u32 k = 2 * ry + 1 < 512 ? 512u * RECIP[2 * ry + 1] : (512u << 16) / (u32)(2 * ry + 1);   // |dy| -> 0..255
    int d0 = -ry, d1 = ry;
    if (cy + d0 < 0) d0 = -cy;
    if (cy + d1 > 159) d1 = 159 - cy;
    c &= 255;
    for (int dy = d0; dy <= d1; dy++) {
        u32 ady = dy < 0 ? -dy : dy;
        u32 idx = (ady * k) >> 16;
        if (idx > 256) idx = 256;
        int hw = (rx * CIRC[idx] + 128) >> 8;
        int a = cx - hw, b = cx + hw;
        if (a < 0) a = 0;
        if (b > 239) b = 239;
        if (a <= b) span(a, b, cy + dy, c);
    }
}

void fill_tri(int x0, int y0, int x1, int y1, int x2, int y2, int c) {
    int t;
    if (y0 > y1) { t = y0; y0 = y1; y1 = t; t = x0; x0 = x1; x1 = t; }
    if (y1 > y2) { t = y1; y1 = y2; y2 = t; t = x1; x1 = x2; x2 = t; }
    if (y0 > y1) { t = y0; y0 = y1; y1 = t; t = x0; x0 = x1; x1 = t; }
    if (y2 < 0 || y0 > 159) return;
    if (y0 == y2) {
        int a = x0, b = x0;
        if (x1 < a) a = x1;
        if (x2 < a) a = x2;
        if (x1 > b) b = x1;
        if (x2 > b) b = x2;
        hspan(a, b, y0, c);
        return;
    }
    int d02 = div16(x2 - x0, y2 - y0);
    int d01 = (y1 != y0) ? div16(x1 - x0, y1 - y0) : 0;
    int d12 = (y2 != y1) ? div16(x2 - x1, y2 - y1) : 0;
    int xa = (x0 << 16) + 0x8000, xb = xa;
    int y = y0;
    if (y1 == y0) xb = (x1 << 16) + 0x8000;
    for (; y < y1; y++) {
        if (y >= 0 && y < 160) hspan(xa >> 16, xb >> 16, y, c);
        xa += d02; xb += d01;
    }
    xb = (x1 << 16) + 0x8000;
    for (; y <= y2; y++) {
        if (y > 159) break;
        if (y >= 0) hspan(xa >> 16, xb >> 16, y, c);
        xa += d02; xb += d12;
    }
}

static inline void span_clip(int a, int b, int y, int c) {
    if (a < 0) a = 0;
    if (b > 239) b = 239;
    if (a <= b) span(a, b, y, c);
}

// Thick line with rounded-ish caps, one span per scanline (no triangles, no per-row divides).
void thick_line(int x0, int y0, int x1, int y1, int w, int c) {
    int t;
    c &= 255;
    if (w < 1) w = 1;
    int dx = x1 - x0, dy = y1 - y0;
    int adx = dx < 0 ? -dx : dx, ady = dy < 0 ? -dy : dy;
    int H = w << 15;          // half width, 16.16
    int hr = w >> 1;          // how far the caps reach past the end points
    int capk = RECIP[2 * hr + 1];
    if (ady >= adx) {
        // steep: walk rows, the centre x moves by sl per row
        if (dy < 0) { t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; dx = -dx; dy = -dy; }
        int sl = dy ? div16(dx, dy) : 0;
        int asl = sl < 0 ? -sl : sl;
        int hw = H + (H >> 8) * ((asl * 3) >> 11);   // horizontal half width of the slanted band
        int ya = y0 - hr, yb = y1 + hr;
        if (ya < 0) ya = 0;
        if (yb > 159) yb = 159;
        int base = (x0 << 16) + 0x8000;
        for (int y = ya; y <= yb; y++) {
            int half = hw, d;
            if (y < y0) { d = y0 - y; t = 0; half = (hw * CIRC[(2 * d * capk) >> 8 > 256 ? 256 : (2 * d * capk) >> 8]) >> 8; }
            else if (y > y1) { d = y - y1; t = dy; half = (hw * CIRC[(2 * d * capk) >> 8 > 256 ? 256 : (2 * d * capk) >> 8]) >> 8; }
            else t = y - y0;
            int cx = base + t * sl;
            int n = (2 * half + 0x8000) >> 16;
            if (n < 1) n = 1;
            int L = (cx - half + 0x8000) >> 16;
            span_clip(L, L + n - 1, y, c);
        }
    } else {
        // shallow: for each row find the x range where the band covers it
        if (dx < 0) { t = x0; x0 = x1; x1 = t; t = y0; y0 = y1; y1 = t; dx = -dx; dy = -dy; }
        int asl = div16(ady, dx);
        int hv = H + (H >> 8) * ((asl * 3) >> 11);   // vertical half thickness
        int vr = (hv + 0x7FFF) >> 16;
        int ymin = y0 < y1 ? y0 : y1, ymax = y0 < y1 ? y1 : y0;
        int ya = ymin - vr, yb = ymax + vr;
        if (ya < 0) ya = 0;
        if (yb > 159) yb = 159;
        int inv = ady ? div16(dx, ady) : 0;       // x per unit of y, 16.16
        for (int y = ya; y <= yb; y++) {
            int lo, hi;
            int e0 = (y - y0) << 16, e9 = (y - y1) << 16;
            if (ady == 0) {
                if (e0 > hv || -e0 > hv) continue;
                lo = 0; hi = dx;
            } else {
                int e1, e2;
                if (dy > 0) { e1 = e0 - hv; e2 = e0 + hv; }
                else { e1 = -e0 - hv; e2 = -e0 + hv; }
                lo = (int)(((s64)e1 * inv) >> 32);
                hi = (int)(((s64)e2 * inv) >> 32);
                if (lo < 0) lo = 0;
                if (hi > dx) hi = dx;
                if (lo > hi) continue;
            }
            if (lo == 0 && e0 <= hv && -e0 <= hv) lo = -hr;
            if (hi == dx && e9 <= hv && -e9 <= hv) hi = dx + hr;
            span_clip(x0 + lo, x0 + hi, y, c);
        }
    }
}

void blit(const u8 *d, int w, int h, int x, int y, int s, int flip) {
    for (int j = 0; j < h; j++) {
        const u8 *row = d + j * w;
        int i = 0;
        while (i < w) {
            int ci = flip ? row[w - 1 - i] : row[i];
            int k = i + 1;
            while (k < w && (flip ? row[w - 1 - k] : row[k]) == ci) k++;
            if (ci) fill_rect(x + i * s, y + j * s, (k - i) * s, s, ci);
            i = k;
        }
    }
}

static inline void px_put(u8 *base, int x, int y, u32 c) {
    volatile u16 *p = (volatile u16 *)(base + y * 240 + (x & ~1));
    if (x & 1) *p = (*p & 0x00FF) | (c << 8);
    else *p = (*p & 0xFF00) | c;
}

// One 5x7 glyph at scale 1 with an optional 1px outline, written pixel by pixel.
static void glyph1(const u8 *gl, int cx, int y, u32 c, int oc) {
    u32 R[9];
    R[0] = 0; R[8] = 0;
    for (int r = 0; r < 7; r++) R[r + 1] = (u32)gl[r] << 1;   // bit 6 = column -1, bit 0 = column 5
    u8 *base = (u8 *)g_back;
    int clip = cx - 1 < 0 || cx + 5 > 239 || y - 1 < 0 || y + 7 > 159;
    for (int j = 0; j < 9; j++) {
        u32 F = R[j], O = 0;
        if (oc >= 0) {
            u32 U = F | (j ? R[j - 1] : 0) | (j < 8 ? R[j + 1] : 0);
            O = (U | (U << 1) | (U >> 1)) & 0x7F & ~F;
        }
        u32 M = F | O;
        if (!M) continue;
        int yy = y - 1 + j;
        if (clip && (unsigned)yy >= 160) continue;
        for (int b = 6; b >= 0; b--) {
            if (!(M & (1u << b))) continue;
            int xx = cx + 5 - b;
            if (clip && (unsigned)xx >= 240) continue;
            px_put(base, xx, yy, (F >> b) & 1 ? c : (u32)oc);
        }
    }
}

// One glyph at scale s >= 2: outline rows are the OR of the glyph rows they touch, so
// every output row is a handful of spans.
static void glyphN(const u8 *gl, int cx, int y, int s, u32 c, int oc) {
    if (oc >= 0) {
        int g = s >= 3 ? 2 : 1;
        u8 U[7 * 8 + 8];
        int n = 7 * s + 2 * g;
        for (int i = 0; i < n; i++) U[i] = 0;
        for (int r = 0; r < 7; r++) {
            u8 bits = gl[r];
            if (!bits) continue;
            for (int i = r * s; i < r * s + s + 2 * g; i++) U[i] |= bits;
        }
        for (int i = 0; i < n; i++) {
            u32 bits = U[i];
            if (!bits) continue;
            int yy = y - g + i;
            if ((unsigned)yy >= 160) continue;
            int col = 0;
            while (col < 5) {
                if (bits & (16u >> col)) {
                    int k = col + 1;
                    while (k < 5 && (bits & (16u >> k))) k++;
                    span_clip(cx + col * s - g, cx + k * s - 1 + g, yy, oc);
                    col = k;
                } else col++;
            }
        }
    }
    for (int r = 0; r < 7; r++) {
        u32 bits = gl[r];
        if (!bits) continue;
        int col = 0;
        while (col < 5) {
            if (bits & (16u >> col)) {
                int k = col + 1;
                while (k < 5 && (bits & (16u >> k))) k++;
                int xa = cx + col * s, xb = cx + k * s - 1;
                for (int yy = y + r * s; yy < y + r * s + s; yy++)
                    if ((unsigned)yy < 160) span_clip(xa, xb, yy, c);
                col = k;
            } else col++;
        }
    }
}

// Text in colour c, with an outline in oc unless oc < 0. '\n' starts a new line.
void text_draw(int x, int y, const char *str, int c, int oc, int s) {
    int cx = x;
    c &= 255;
    if (oc >= 0) oc &= 255;
    if (s < 1) s = 1;
    for (; *str; str++) {
        unsigned ch = (u8)*str;
        if (ch == '\n') { cx = x; y += 9 * s; continue; }
        if (ch < 32 || ch > 127) ch = '?';
        const u8 *gl = FONT + (ch - 32) * 8;
        if (cx > 240) break;
        if (ch != ' ' && cx + 6 * s >= 0 && y + 8 * s >= 0 && y - 2 * s < 160) {
            if (s == 1) glyph1(gl, cx, y, c, oc);
            else glyphN(gl, cx, y, s, c, oc);
        }
        cx += (gl[7] + 1) * s;
    }
}

static u8 tmpl[2][256 + 240 + 8] __attribute__((aligned(4)));

// Full-screen two-colour patterns, built from template rows + 32-bit DMA copies.
// tmpl[0] starts at phase 0, tmpl[1] at phase 2, so every even offset has a word-aligned source.
void bg_pattern(int kind, int c1, int c2, int size, int ox, int oy) {
    int period = size * 2;
    if (period > 256) period = 256;
    int ph = 0;
    for (int i = 0; i < 248 + period; i++) {
        tmpl[0][i] = ph < size ? c1 : c2;
        if (++ph == period) ph = 0;
    }
    for (int i = 0; i < 246 + period; i++) tmpl[1][i] = tmpl[0][i + 2];
    ox %= period;
    if (ox < 0) ox += period;
    oy %= period;
    if (oy < 0) oy += period;
    u8 *dst = (u8 *)g_back;
    int off = ox;                 // PAT_DIAG: shifts one pixel per row
    int band = oy % size, odd = oy >= size ? 1 : 0;   // PAT_CHECK: which half of the period
    for (int y = 0; y < 160; y++, dst += 240) {
        int o;
        if (kind == PAT_DIAG) { o = off; if (++off == period) off = 0; }
        else if (kind == PAT_CHECK) {
            o = ox + (odd ? size : 0);
            if (o >= period) o -= period;
            if (++band == size) { band = 0; odd ^= 1; }
        } else o = ox;
        o &= ~1;
        const u8 *src = (o & 2) ? &tmpl[1][o - 2] : &tmpl[0][o];
        REG_DMA3SAD = (u32)src;
        REG_DMA3DAD = (u32)dst;
        REG_DMA3CNT = 60 | 0x84000000;
    }
}

// Static-background cache in EWRAM: draw a scene's unchanging part once, then copy it each frame.
static u32 s_cache[240 * 160 / 4] __attribute__((section(".ewram"), aligned(4)));
static int s_cache_id = -1;
int bg_cached(int id) {
    if (id != s_cache_id) return 0;
    REG_DMA3SAD = (u32)s_cache;
    REG_DMA3DAD = (u32)g_back;
    REG_DMA3CNT = (240 * 160 / 4) | 0x84000000;
    return 1;
}
void bg_store(int id) {
    REG_DMA3SAD = (u32)g_back;
    REG_DMA3DAD = (u32)s_cache;
    REG_DMA3CNT = (240 * 160 / 4) | 0x84000000;
    s_cache_id = id;
}
void bg_forget(void) { s_cache_id = -1; }
