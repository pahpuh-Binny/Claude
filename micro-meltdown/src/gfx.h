#ifndef GFX_H
#define GFX_H
#include "gba.h"
#include "assets.h"

#define SCR_W 240
#define SCR_H 160

extern u16 *g_back;      // back buffer (Mode 4, 8bpp)
extern u32 g_frame;      // frames since boot

// ---- core (ARM, IWRAM) ----
LC void hspan(int x0, int x1, int y, int c);
LC void fill_rect(int x, int y, int w, int h, int c);
LC void fill_ellipse(int cx, int cy, int rx, int ry, int c);
LC void fill_tri(int x0, int y0, int x1, int y1, int x2, int y2, int c);
LC void plot(int x, int y, int c);
LC void blit(const u8 *spr, int w, int h, int x, int y, int scale, int flip);
LC void text_draw(int x, int y, const char *s, int c, int oc, int scale);  // oc < 0: no outline
LC u32 isqrt(u32 n);
extern u16 CIRC[257];
extern u32 RECIP[512];
// Half width of an ellipse row (same shape fill_ellipse draws), table driven.
static inline int ell_hw(int rx, int ry, int dy) {
    if (dy < 0) dy = -dy;
    u32 n = 2 * ry + 1;
    u32 idx = n < 512 ? ((u32)dy * 512u * RECIP[n]) >> 16 : ((u32)dy * 512u) / n;
    if (idx > 256) idx = 256;
    return (rx * CIRC[idx] + 128) >> 8;
}
LC void bg_pattern(int kind, int c1, int c2, int size, int ox, int oy);
// Static background cache (EWRAM): if (!bg_cached(id)) { draw the static part; bg_store(id); }
LC int bg_cached(int id);
LC void bg_store(int id);
LC void bg_forget(void);

enum { PAT_DIAG, PAT_CHECK, PAT_VSTRIPE };

// ---- helpers (Thumb) ----
void gfx_init(void);
void gfx_flip(void);
void gfx_clear(int c);
void pal_set(int idx, u32 rgb);
void pal_cycle_rainbow(void);

static inline void fill_circle(int cx, int cy, int r, int c) { fill_ellipse(cx, cy, r, r, c); }
void blob(int cx, int cy, int rx, int ry, int c);              // outlined ellipse
void rect_o(int x, int y, int w, int h, int c);                // outlined rectangle
void tri_o(int x0, int y0, int x1, int y1, int x2, int y2, int c);
void line(int x0, int y0, int x1, int y1, int c);
LC void thick_line(int x0, int y0, int x1, int y1, int w, int c); // round caps
void googly(int x, int y, int r, int lx, int ly);              // look dir -256..256
void googly_w(int x, int y, int r, int seed);                  // jiggly googly eye
void hbands(int y0, int y1, const u8 *cols, int n);            // vertical gradient bands
void bg_rays(int cx, int cy, int c1, int c2, int n, int rot);
void bg_dots(int c1, int c2, int sp, int r, int ox, int oy);

void text(int x, int y, const char *s, int c, int scale);
void text_o(int x, int y, const char *s, int c, int oc, int scale);
void text_c(int cx, int y, const char *s, int c, int oc, int scale);
int  text_w(const char *s, int scale);
char *itoa_s(int v, char *buf);
void bubble(int x, int y, int w, int h, int tailx, int taily); // speech bubble

int isin(int a);  // a: 256 per turn, returns -256..256
int icos(int a);
int iatan2(int y, int x); // returns 0..255
int iabs(int v);
int clamp(int v, int lo, int hi);

void half_ellipse(int cx, int cy, int rx, int ry, int c);
void grin(int x, int y, int w, int h, int teeth);
void frown(int x, int y, int w);
void draw_star(int cx, int cy, int r, int c, int rot);
void splat(int x, int y, int r, int c, int seed);
void burst(int x, int y, int r, int t, int c1, int c2);  // ring of dots flying outward
void icon_a(int x, int y);
void icon_dpad(int x, int y);
void icon_lr(int x, int y);
#endif
