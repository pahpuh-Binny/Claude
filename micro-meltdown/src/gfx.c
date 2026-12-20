#include "gfx.h"

u16 *g_back;
u32 g_frame;
static volatile u32 s_fill;

void gfx_init(void) {
    REG_DISPCNT = 0x0004 | 0x0400; // mode 4, BG2 on, page 0 shown
    for (int i = 0; i < PAL_COUNT; i++) PAL_BG[i] = PALETTE[i];
    g_back = (u16 *)0x0600A000;
    for (int i = 0; i <= 256; i++) CIRC[i] = isqrt(65536 - i * i);
    RECIP[0] = 0;
    for (int i = 1; i < 512; i++) RECIP[i] = 65536 / i;
}

void gfx_flip(void) {
    REG_DISPCNT ^= 0x0010;
    g_back = (REG_DISPCNT & 0x0010) ? (u16 *)0x06000000 : (u16 *)0x0600A000;
}

void gfx_clear(int c) {
    c &= 255;
    s_fill = c | (c << 8) | (c << 16) | (c << 24);
    REG_DMA3SAD = (u32)&s_fill;
    REG_DMA3DAD = (u32)g_back;
    REG_DMA3CNT = (240 * 160 / 4) | 0x85000000; // 32-bit, fixed source
}

void pal_set(int idx, u32 rgb) {
    u32 r = (rgb >> 16) & 255, g = (rgb >> 8) & 255, b = rgb & 255;
    PAL_BG[idx] = (r >> 3) | ((g >> 3) << 5) | ((b >> 3) << 10);
}

void pal_cycle_rainbow(void) {
    int o = (g_frame >> 2) & 7;
    for (int i = 0; i < 8; i++) PAL_BG[C_RB0 + i] = PALETTE[C_RB0 + ((i + o) & 7)];
}

int isin(int a) { return SINE[a & 255]; }
int icos(int a) { return SINE[(a + 64) & 255]; }
int iabs(int v) { return v < 0 ? -v : v; }
int clamp(int v, int lo, int hi) { return v < lo ? lo : (v > hi ? hi : v); }

int iatan2(int y, int x) {
    if (x == 0 && y == 0) return 0;
    int ax = iabs(x), ay = iabs(y), a;
    if (ax >= ay) a = ATAN_T[(ay * 64) / ax];
    else a = 64 - ATAN_T[(ax * 64) / ay];
    if (x < 0) a = 128 - a;
    if (y < 0) a = 256 - a;
    return a & 255;
}

void blob(int cx, int cy, int rx, int ry, int c) {
    fill_ellipse(cx, cy, rx + 2, ry + 2, C_BLACK);
    fill_ellipse(cx, cy, rx, ry, c);
}

void rect_o(int x, int y, int w, int h, int c) {
    fill_rect(x - 2, y - 2, w + 4, h + 4, C_BLACK);
    fill_rect(x, y, w, h, c);
}

void line(int x0, int y0, int x1, int y1, int c) {
    int dx = iabs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    int dy = -iabs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    int err = dx + dy;
    for (int n = 0; n < 1000; n++) {
        plot(x0, y0, c);
        if (x0 == x1 && y0 == y1) break;
        int e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
    }
}

void tri_o(int x0, int y0, int x1, int y1, int x2, int y2, int c) {
    thick_line(x0, y0, x1, y1, 4, C_BLACK);
    thick_line(x1, y1, x2, y2, 4, C_BLACK);
    thick_line(x2, y2, x0, y0, 4, C_BLACK);
    fill_tri(x0, y0, x1, y1, x2, y2, c);
}

void googly(int x, int y, int r, int lx, int ly) {
    fill_circle(x, y, r + 1, C_BLACK);
    fill_circle(x, y, r, C_WHITE);
    int pr = (r * 11) / 20;
    if (pr < 1) pr = 1;
    int m = r - pr;
    if (m < 0) m = 0;
    int px = x + (lx * m) / 256, py = y + (ly * m) / 256;
    fill_circle(px, py, pr, C_BLACK);
    if (pr >= 3) plot(px - pr / 2, py - pr / 2, C_WHITE);
}

// Googly eyes: the pupils "fall" downward and wobble around lazily.
void googly_w(int x, int y, int r, int seed) {
    int a = (int)(g_frame * 5) + seed * 77;
    int lx = (isin(a) * 3) / 5 + (isin(a * 3 + seed) >> 3);
    int ly = 150 + (icos(a * 2) >> 2);
    googly(x, y, r, lx, ly);
}

void hbands(int y0, int y1, const u8 *cols, int n) {
    int h = y1 - y0;
    for (int i = 0; i < n; i++) {
        int a = y0 + (h * i) / n, b = y0 + (h * (i + 1)) / n;
        fill_rect(0, a, 240, b - a, cols[i]);
    }
}

void bg_rays(int cx, int cy, int c1, int c2, int n, int rot) {
    gfx_clear(c1);
    int step = 256 / n;
    for (int i = 0; i < n; i += 2) {
        int a0 = rot + i * step, a1 = a0 + step;
        fill_tri(cx, cy, cx + (icos(a0) * 300 >> 8), cy + (isin(a0) * 300 >> 8),
                 cx + (icos(a1) * 300 >> 8), cy + (isin(a1) * 300 >> 8), c2);
    }
}

void bg_dots(int c1, int c2, int sp, int r, int ox, int oy) {
    gfx_clear(c1);
    for (int y = -sp + (oy % sp); y < 160 + sp; y += sp) {
        int row = (y - oy) / sp;
        int xo = (row & 1) ? sp / 2 : 0;
        for (int x = -sp + ((ox + xo) % sp); x < 240 + sp; x += sp) fill_circle(x, y, r, c2);
    }
}

int text_w(const char *s, int scale) {
    int w = 0, best = 0;
    for (; *s; s++) {
        unsigned ch = (u8)*s;
        if (ch == '\n') { if (w > best) best = w; w = 0; continue; }
        if (ch < 32 || ch > 127) ch = '?';
        w += (FONT[(ch - 32) * 8 + 7] + 1) * scale;
    }
    if (w > best) best = w;
    return best > 0 ? best - scale : 0;
}

void text(int x, int y, const char *s, int c, int scale) { text_draw(x, y, s, c, -1, scale); }

void text_o(int x, int y, const char *s, int c, int oc, int scale) { text_draw(x, y, s, c, oc, scale); }

void text_c(int cx, int y, const char *s, int c, int oc, int scale) {
    text_draw(cx - text_w(s, scale) / 2, y, s, c, oc, scale);
}

char *itoa_s(int v, char *buf) {
    char tmp[12];
    int n = 0, neg = v < 0;
    if (neg) v = -v;
    do { tmp[n++] = '0' + v % 10; v /= 10; } while (v);
    int i = 0;
    if (neg) buf[i++] = '-';
    while (n) buf[i++] = tmp[--n];
    buf[i] = 0;
    return buf;
}

void bubble(int x, int y, int w, int h, int tx, int ty) {
    int mx = x + w / 2;
    fill_tri(mx - 8, y + h / 2, mx + 8, y + h / 2, tx, ty, C_BLACK);
    fill_rect(x - 2, y + 2, w + 4, h - 4, C_BLACK);
    fill_rect(x + 2, y - 2, w - 4, h + 4, C_BLACK);
    fill_rect(x, y, w, h, C_WHITE);
    fill_tri(mx - 5, y + h / 2, mx + 5, y + h / 2, tx + (mx - tx) / 6, ty + (y + h / 2 - ty) / 6, C_WHITE);
}

void icon_a(int x, int y) {
    blob(x, y, 8, 8, C_RED);
    text(x - 2, y - 3, "A", C_WHITE, 1);
}

void icon_dpad(int x, int y) {
    fill_rect(x - 10, y - 4, 21, 9, C_BLACK);
    fill_rect(x - 4, y - 10, 9, 21, C_BLACK);
    fill_rect(x - 8, y - 2, 17, 5, C_DGRAY);
    fill_rect(x - 2, y - 8, 5, 17, C_DGRAY);
}

void icon_lr(int x, int y) {
    icon_dpad(x, y);
    fill_rect(x - 8, y - 2, 4, 5, C_YELLOW);
    fill_rect(x + 5, y - 2, 4, 5, C_YELLOW);
}

// lower half of an ellipse (for bowls, grins)
void half_ellipse(int cx, int cy, int rx, int ry, int c) {
    if (ry <= 0) return;
    for (int dy = 0; dy <= ry; dy++) {
        int s = isqrt(ry * ry + ry - dy * dy);
        int hw = rx * s / ry;
        hspan(cx - hw, cx + hw, cy + dy, c);
    }
}

void grin(int x, int y, int w, int h, int teeth) {
    half_ellipse(x, y, w + 2, h + 2, C_BLACK);
    half_ellipse(x, y, w, h, C_DRED);
    if (h > 4) fill_ellipse(x, y + h - 2, w / 2, h / 3, C_PINK);
    if (teeth) fill_rect(x - 3 + (teeth > 1 ? 5 : 0), y, 5, 4, C_WHITE);
}

void frown(int x, int y, int w) {
    thick_line(x - w, y + 3, x - w / 2, y - 1, 3, C_BLACK);
    thick_line(x - w / 2, y - 1, x + w / 2, y - 1, 3, C_BLACK);
    thick_line(x + w / 2, y - 1, x + w, y + 3, 3, C_BLACK);
}


void draw_star(int cx, int cy, int r, int c, int rot) {
    int ox[5], oy[5], ix[5], iy[5];
    for (int k = 0; k < 5; k++) {
        int a = rot + k * 51 - 64, b = a + 25;
        ox[k] = cx + (icos(a) * r >> 8); oy[k] = cy + (isin(a) * r >> 8);
        ix[k] = cx + (icos(b) * r * 2 / 5 >> 8); iy[k] = cy + (isin(b) * r * 2 / 5 >> 8);
    }
    for (int k = 0; k < 5; k++) {
        int p = (k + 4) % 5;
        fill_tri(ox[k], oy[k], ix[k], iy[k], ix[p], iy[p], c);
        fill_tri(cx, cy, ix[k], iy[k], ix[p], iy[p], c);
    }
}

void splat(int x, int y, int r, int c, int seed) {
    fill_circle(x, y, r, c);
    for (int i = 0; i < 7; i++) {
        int a = seed * 37 + i * 37;
        int d = r * (5 + ((seed + i * 3) % 4)) / 6;
        fill_circle(x + (icos(a) * d >> 8), y + (isin(a) * d >> 8) / 2, r / 3 + ((seed + i) & 1), c);
    }
}

void burst(int x, int y, int r, int t, int c1, int c2) {
    for (int i = 0; i < 8; i++) {
        int a = i * 32 + t * 4;
        int d = r + (t * 3);
        fill_circle(x + (icos(a) * d >> 8), y + (isin(a) * d >> 8), 3, (i & 1) ? c1 : c2);
    }
}
