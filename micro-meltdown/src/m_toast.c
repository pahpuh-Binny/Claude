// TOASTBOT 3000's channel: tech.
#include "game.h"
#define FX(n) ((n) << 8)

static void stars_bg(int t, int speed) {
    gfx_clear(C_NIGHT);
    for (int i = 0; i < 30; i++) {
        int x = ((i * 89 + 7) - (t * speed * (1 + (i % 3))) / 4) % 240;
        if (x < 0) x += 240;
        plot(x, (i * 47 + 3) % 160, (i % 4) ? C_WHITE : C_CYAN);
    }
}

// ======================================================================= TOAST!
// Hold A to toast, let go when it's golden.
static int ts_heat, ts_held, ts_done, ts_rate, ts_lo, ts_hi, ts_pop, ts_kind;

static void toast_init(void) {
    static const u8 RATE[3] = {6, 8, 10};
    static const u16 LO[3] = {520, 560, 590};
    static const u16 HI[3] = {720, 690, 670};
    ts_heat = 0; ts_held = 0; ts_done = 0; ts_pop = 0; ts_kind = 0;
    ts_rate = RATE[m_diff]; ts_lo = LO[m_diff]; ts_hi = HI[m_diff];
}

static void toast_update(void) {
    if (ts_done) { ts_pop++; return; }
    if (m_result) return;
    if (HELD(KEY_A)) {
        if (!ts_held) sfx(SFX_HIT);
        ts_held = 1;
        ts_heat += ts_rate;
        if (ts_heat >= 1000) { ts_heat = 1000; ts_done = 1; ts_kind = 3; micro_lose(); sfx(SFX_BOOM); }
    } else if (ts_held && ts_heat > 60) {
        ts_done = 1;
        if (ts_heat < ts_lo) { ts_kind = 1; micro_lose(); sfx(SFX_BUZZ); }
        else if (ts_heat > ts_hi) { ts_kind = 2; micro_lose(); sfx(SFX_BUZZ); }
        else { ts_kind = 0; micro_win(); sfx(SFX_DING); }
    } else ts_held = 0;
}

static int toast_col(int h) {
    if (h < 250) return C_TOAST1;
    if (h < 480) return C_TOAST2;
    if (h < 740) return C_TOAST3;
    if (h < 900) return C_TOAST4;
    return C_TOAST5;
}

static void toast_draw(void) {
    bg_pattern(PAT_CHECK, C_MINT, C_WHITE, 16, 0, 0);
    fill_rect(0, 118, 240, 42, C_BLACK);
    fill_rect(0, 120, 240, 40, C_TAN);
    fill_rect(0, 120, 240, 4, C_BROWN);
    // toast slice
    int pop = ts_done ? (ts_pop < 10 ? ts_pop * 6 : 60 - (ts_pop - 10) / 2) : 0;
    if (pop < 30 && ts_done) pop = 30;
    int ty = 50 - pop + (ts_held && !ts_done ? 18 : 0);
    int tc = toast_col(ts_heat);
    rect_o(86, ty, 48, 40, tc);
    blob(96, ty, 10, 8, tc);
    blob(124, ty, 10, 8, tc);
    fill_rect(88, ty, 44, 10, tc);
    if (ts_done) {
        if (ts_kind == 0) { googly_w(102, ty + 12, 5, 40); googly_w(118, ty + 12, 5, 41); grin(110, ty + 22, 8, 6, 0); fill_rect(98, ty - 4, 24, 6, C_YELLOW); }
        else if (ts_kind == 1) { googly(102, ty + 12, 5, 0, 200); googly(118, ty + 12, 5, 0, 200); text_o(90, ty - 20, "RAW!", C_WHITE, C_BLACK, 2); }
        else { text(98, ty + 10, "X X", C_RED, 1); frown(110, ty + 24, 6); }
    }
    // toaster
    int hot = ts_held && !ts_done;
    fill_rect(66, 64, 88, 56, C_BLACK);
    fill_rect(62, 70, 96, 46, C_BLACK);
    fill_rect(68, 66, 84, 52, C_LGRAY);
    fill_rect(64, 72, 92, 42, C_LGRAY);
    fill_rect(72, 70, 10, 44, C_WHITE);
    fill_rect(84, 64, 52, 6, hot ? C_ORANGE : C_BLACK);
    googly_w(98, 88, 7, 42);
    googly_w(122, 88, 7, 43);
    if (hot) grin(110, 100, 8, 5, 0);
    else fill_rect(104, 102, 12, 2, C_BLACK);
    int lev = hot ? 28 : 0;
    fill_rect(156, 72 + lev, 14, 6, C_BLACK);
    blob(172, 75 + lev, 5, 5, C_RED);
    blob(80, 122, 8, 3, C_DGRAY);
    blob(140, 122, 8, 3, C_DGRAY);
    // smoke / fire
    if (ts_heat > 760 && !(ts_done && ts_kind != 3 && ts_kind != 2)) {
        for (int i = 0; i < 4; i++) {
            int sy = 50 - ((m_t * 2 + i * 12) % 50);
            fill_circle(96 + i * 10 + (isin(m_t * 5 + i * 60) >> 6), sy, 6 + i % 2, ts_heat > 900 ? C_DGRAY : C_GRAY);
        }
    }
    if (ts_kind == 3) for (int i = 0; i < 5; i++) fill_tri(88 + i * 10, 64, 96 + i * 10, 64, 92 + i * 10, 40 - ((m_t * 3 + i * 9) % 16), (i & 1) ? C_ORANGE : C_YELLOW);
    // gauge
    rect_o(200, 20, 16, 100, C_TOAST1);
    int ylo = 120 - ts_lo / 10, yhi = 120 - ts_hi / 10;
    fill_rect(200, 20, 16, 100 - 76, C_TOAST5);
    fill_rect(200, 120 - 76, 16, 76 - 48, C_TOAST4);
    fill_rect(200, yhi, 16, ylo - yhi, C_LIME);
    fill_rect(200, 120 - 25, 16, 25, C_TOAST1);
    int my = 120 - ts_heat / 10;
    fill_tri(196, my, 188, my - 5, 188, my + 5, C_RED);
    fill_rect(198, my - 1, 20, 2, C_BLACK);
    text(220, yhi + (ylo - yhi) / 2 - 3, "*", C_GOLD, 1);
}

// ======================================================================= LAND!
// Hold A to fire the thruster and land softly on the pad.
static int ld_x, ld_y, ld_vx, ld_vy, ld_fuel, ld_px, ld_done, ld_thr, ld_g;

static void land_init(void) {
    static const u8 G[3] = {7, 9, 11};
    static const u8 FUEL[3] = {140, 110, 90};
    ld_g = G[m_diff];
    ld_y = FX(18); ld_vy = 32; ld_fuel = FUEL[m_diff];
    ld_done = 0; ld_thr = 0;
    if (m_diff == 0) { ld_x = FX(120); ld_px = 120; ld_vx = 0; }
    else { ld_px = rrange(50, 190); ld_x = FX(rrange(40, 200)); ld_vx = rrange(-80, 80); }
}

static void land_update(void) {
    if (ld_done) return;
    ld_thr = 0;
    if (HELD(KEY_A) && ld_fuel > 0 && !m_result) { ld_vy -= 30; ld_fuel--; ld_thr = 1; }
    if (m_diff > 0 && !m_result) {
        if (HELD(KEY_LEFT)) ld_vx -= 8;
        if (HELD(KEY_RIGHT)) ld_vx += 8;
        ld_vx = clamp(ld_vx, -300, 300);
    }
    ld_vy += ld_g;
    ld_x += ld_vx;
    ld_y += ld_vy;
    if (ld_x < FX(10)) { ld_x = FX(10); ld_vx = 0; }
    if (ld_x > FX(230)) { ld_x = FX(230); ld_vx = 0; }
    if ((ld_y >> 8) >= 114) {
        ld_y = FX(114);
        int on = iabs((ld_x >> 8) - ld_px) < 20;
        if (ld_vy < 300 && on) { ld_done = 1; micro_win(); sfx(SFX_DING); }
        else { ld_done = 2; micro_lose(); sfx(SFX_BOOM); }
        ld_vy = 0;
    }
}

static void land_draw(void) {
    stars_bg(0, 0);
    fill_circle(40, 30, 16, C_SKY);
    fill_circle(34, 26, 5, C_GREEN);
    fill_circle(46, 36, 4, C_GREEN);
    fill_ellipse(120, 160, 160, 34, C_GRAY);
    fill_ellipse(60, 138, 12, 4, C_DGRAY);
    fill_ellipse(190, 142, 16, 5, C_DGRAY);
    fill_ellipse(150, 150, 8, 3, C_DGRAY);
    // pad
    rect_o(ld_px - 22, 128, 44, 6, C_YELLOW);
    for (int i = 0; i < 5; i++) fill_rect(ld_px - 20 + i * 9, 128, 4, 6, C_BLACK);
    fill_circle(ld_px - 22, 126, 2, ((m_t >> 3) & 1) ? C_RED : C_DRED);
    fill_circle(ld_px + 22, 126, 2, ((m_t >> 3) & 1) ? C_DRED : C_RED);
    int x = ld_x >> 8, y = ld_y >> 8;
    if (ld_done == 2) {
        int t = m_t - m_rest;
        burst(x, y, 6, t, C_ORANGE, C_YELLOW);
        splat(x, y + 6, 12 + (t < 10 ? t : 10), C_ORANGE, 2);
        splat(x, y + 6, 6 + (t < 10 ? t / 2 : 5), C_YELLOW, 6);
        text(x - 8, y - 4, "X X", C_BLACK, 1);
    } else {
        if (ld_thr) {
            int fl = 10 + ((m_t >> 1) & 1) * 6;
            fill_tri(x - 7, y + 12, x + 7, y + 12, x, y + 12 + fl, C_ORANGE);
            fill_tri(x - 4, y + 12, x + 4, y + 12, x, y + 8 + fl, C_YELLOW);
        }
        thick_line(x - 12, y + 6, x - 17, y + 14, 3, C_BLACK);
        thick_line(x + 12, y + 6, x + 17, y + 14, 3, C_BLACK);
        rect_o(x - 14, y - 10, 28, 18, C_LGRAY);
        fill_rect(x - 9, y - 16, 7, 6, C_TOAST2);
        fill_rect(x + 2, y - 16, 7, 6, C_TOAST2);
        fill_rect(x - 14, y - 10, 28, 2, C_BLACK);
        googly(x - 5, y - 2, 4, ld_vx, ld_vy > 200 ? -200 : 120);
        googly(x + 5, y - 2, 4, ld_vx, ld_vy > 200 ? -200 : 120);
        if (ld_done == 1) grin(x, y + 3, 4, 3, 0);
    }
    // speed + fuel gauges
    rect_o(206, 20, 26, 60, C_BLACK);
    text(207, 10, "SPD", C_WHITE, 1);
    int sp = clamp(ld_vy * 56 / 600, -2, 56);
    fill_rect(208, 22, 22, 56 * 300 / 600, C_DGREEN);
    if (sp > 0) fill_rect(208, 22, 22, sp, ld_vy < 300 ? C_LIME : C_RED);
    fill_rect(206, 22 + 28, 26, 1, C_WHITE);
    text(6, 6, "FUEL", C_WHITE, 1);
    fill_rect(32, 5, 62, 9, C_DGRAY);
    fill_rect(33, 6, ld_fuel * 60 / 140, 7, C_ORANGE);
}

// ======================================================================= SPOT!
// One robot is different. Find it and zap it.
static int sp_cols, sp_rows, sp_odd, sp_cur, sp_kind, sp_pick, sp_zap;

static void spot_init(void) {
    static const u8 CO[3] = {3, 4, 4}, RO[3] = {2, 2, 3};
    sp_cols = CO[m_diff]; sp_rows = RO[m_diff];
    sp_odd = rnd(sp_cols * sp_rows);
    sp_cur = 0;
    if (sp_cur == sp_odd) sp_cur = (sp_cur + 1) % (sp_cols * sp_rows);
    sp_kind = rnd(5);
    sp_pick = -1; sp_zap = 0;
}

static void spot_update(void) {
    if (sp_zap) sp_zap++;
    if (m_result) return;
    int n = sp_cols * sp_rows;
    int cx = sp_cur % sp_cols, cy = sp_cur / sp_cols;
    if (HIT(KEY_LEFT)) { cx = (cx + sp_cols - 1) % sp_cols; sfx(SFX_BLIP); }
    if (HIT(KEY_RIGHT)) { cx = (cx + 1) % sp_cols; sfx(SFX_BLIP); }
    if (HIT(KEY_UP)) { cy = (cy + sp_rows - 1) % sp_rows; sfx(SFX_BLIP); }
    if (HIT(KEY_DOWN)) { cy = (cy + 1) % sp_rows; sfx(SFX_BLIP); }
    sp_cur = (cy * sp_cols + cx) % n;
    if (HIT(KEY_A)) {
        sp_pick = sp_cur; sp_zap = 1;
        sfx(SFX_ZAP);
        if (sp_cur == sp_odd) micro_win(); else micro_lose();
    }
}

static void robot(int x, int y, int odd, int kind, int t, int fried) {
    int body = C_STEEL, bulb = C_RED, eyes = 2, mouth = 0, ant = 1;
    if (odd) {
        int subtle = m_diff == 2;
        switch (kind) {
        case 0: body = subtle ? C_GRAY : C_TEAL; break;
        case 1: bulb = subtle ? C_ORANGE : C_LIME; break;
        case 2: eyes = 1; break;
        case 3: mouth = 1; break;
        default: ant = 0; break;
        }
    }
    if (fried) { body = C_DGRAY; bulb = C_BLACK; }
    if (ant) {
        thick_line(x, y - 14, x, y - 22, 2, C_BLACK);
        blob(x, y - 24, 3, 3, ((t >> 4) & 1) && !fried ? bulb : (fried ? C_BLACK : bulb));
    }
    rect_o(x - 13, y - 13, 26, 24, body);
    fill_rect(x - 13, y - 13, 26, 4, C_WHITE);
    if (eyes == 2) { googly(x - 6, y - 3, 4, 0, 0); googly(x + 6, y - 3, 4, 0, 0); }
    else googly(x, y - 3, 5, 0, 0);
    if (mouth) frown(x, y + 7, 4);
    else fill_rect(x - 5, y + 5, 11, 2, C_BLACK);
    fill_rect(x - 8, y + 12, 6, 5, C_BLACK);
    fill_rect(x + 3, y + 12, 6, 5, C_BLACK);
    if (fried) { fill_circle(x, y - 26, 5, C_GRAY); fill_circle(x + 5, y - 32, 4, C_GRAY); }
}

static void spot_draw(void) {
    int cw = 200 / sp_cols, ch = sp_rows == 2 ? 56 : 42;
    int ox = 120 - cw * sp_cols / 2 + cw / 2, oy = sp_rows == 2 ? 50 : 32;
    // the robots only change when one is picked, so they live in the cached background
    if (!bg_cached(2 + sp_pick)) {
        bg_pattern(PAT_CHECK, C_NAVY, C_NAVY, 10, 0, 0);
        for (int i = 0; i < 12; i++) fill_rect(i * 20 + 10, 0, 1, 160, C_DSEA);
        for (int i = 0; i < 8; i++) fill_rect(0, i * 20 + 10, 240, 1, C_DSEA);
        for (int i = 0; i < sp_cols * sp_rows; i++) {
            if (sp_pick == i && i == sp_odd) continue;
            int x = ox + (i % sp_cols) * cw, y = oy + (i / sp_cols) * ch;
            robot(x, y, i == sp_odd, sp_kind, 0, sp_pick == i);
        }
        bg_store(2 + sp_pick);
    }
    for (int i = 0; i < sp_cols * sp_rows; i++) {
        int x = ox + (i % sp_cols) * cw, y = oy + (i / sp_cols) * ch;
        if (sp_pick == i && i == sp_odd) {
            burst(x, y, 4, sp_zap, C_YELLOW, C_CYAN);
            text_c(x, y - 6, "FOUND!", C_YELLOW, C_BLACK, 1);
            continue;
        }
        if (i == sp_cur && !m_result) {
            int s = 18 + ((m_t >> 2) & 1);
            fill_rect(x - s, y - s - 6, 2 * s, 3, C_YELLOW);
            fill_rect(x - s, y + s - 3, 2 * s, 3, C_YELLOW);
            fill_rect(x - s, y - s - 6, 3, 2 * s + 6, C_YELLOW);
            fill_rect(x + s - 3, y - s - 6, 3, 2 * s + 6, C_YELLOW);
        }
        if (sp_zap && sp_zap < 10 && sp_pick == i) thick_line(x, 0, x, y - 20, 3, C_CYAN);
    }
    if (m_result < 0 && m_t - m_rest > 10) {
        int i = sp_odd;
        int x = ox + (i % sp_cols) * cw, y = oy + (i / sp_cols) * ch;
        if ((m_t >> 2) & 1) text_c(x, y - 34, "THIS ONE!", C_RED, C_BLACK, 1);
    }
}

// ======================================================================= PLUG!
// Steer the plug into the socket. Don't touch the sparks!
#define PL_TRAIL 48
static int pl_x, pl_y, pl_tx[PL_TRAIL], pl_ty[PL_TRAIL], pl_head, pl_sx, pl_sy, pl_zx, pl_zy, pl_za, pl_done;

static void plug_init(void) {
    pl_x = FX(30); pl_y = FX(rrange(40, 120));
    for (int i = 0; i < PL_TRAIL; i++) { pl_tx[i] = 0; pl_ty[i] = pl_y >> 8; }
    pl_head = 0;
    pl_sx = rrange(170, 214); pl_sy = rrange(34, 120);
    pl_zx = rrange(90, 150); pl_zy = rrange(40, 110); pl_za = rnd(256);
    pl_done = 0;
}

static void plug_update(void) {
    if (pl_done || m_result) { pl_done++; return; }
    int s = 560;
    if (HELD(KEY_LEFT)) pl_x -= s;
    if (HELD(KEY_RIGHT)) pl_x += s;
    if (HELD(KEY_UP)) pl_y -= s;
    if (HELD(KEY_DOWN)) pl_y += s;
    pl_x = clamp(pl_x, FX(12), FX(228));
    pl_y = clamp(pl_y, FX(12), FX(136));
    if ((m_t & 3) == 0) {
        pl_head = (pl_head + 1) % PL_TRAIL;
        pl_tx[pl_head] = pl_x >> 8; pl_ty[pl_head] = pl_y >> 8;
    }
    if (m_diff == 2) pl_sy = 78 + (isin(m_t * 2) * 44 >> 8);
    pl_za += 3;
    int px = (pl_x >> 8) + 14, py = pl_y >> 8;
    if (iabs(px - pl_sx) < 7 && iabs(py - pl_sy) < 7) { pl_done = 1; micro_win(); sfx(SFX_ZAP); }
    if (m_diff >= 1) {
        int zx = pl_zx + (icos(pl_za) * 30 >> 8), zy = pl_zy + (isin(pl_za) * 30 >> 8);
        int dx = (pl_x >> 8) - zx, dy = py - zy;
        if (dx * dx + dy * dy < 14 * 14) { micro_lose(); sfx(SFX_HURT); }
    }
}

static void plug_draw(void) {
    bg_pattern(PAT_DIAG, C_PEACH, C_SALMON, 10, 0, 0);
    // lamp
    int lit = m_result > 0;
    if (lit) fill_circle(30, 30, 24 + ((m_t >> 2) & 1) * 2, C_LEMON);
    blob(30, 30, 12, 12, lit ? C_YELLOW : C_LGRAY);
    fill_rect(24, 40, 12, 8, C_GRAY);
    thick_line(30, 48, 30, 0, 2, C_BLACK);
    // socket face
    int sx = pl_sx, sy = pl_sy;
    rect_o(sx - 12, sy - 16, 24, 32, C_WHITE);
    fill_rect(sx - 6, sy - 9, 3, 7, C_BLACK);
    fill_rect(sx + 4, sy - 9, 3, 7, C_BLACK);
    if (m_result > 0) grin(sx, sy + 4, 6, 5, 0);
    else if (m_result < 0) frown(sx, sy + 8, 5);
    else fill_ellipse(sx, sy + 7, 3, 3 + ((m_t >> 3) & 1), C_BLACK);
    // cable trail
    int prevx = 0, prevy = pl_ty[(pl_head + 1) % PL_TRAIL];
    for (int k = 1; k <= PL_TRAIL; k++) {
        int i = (pl_head + k) % PL_TRAIL;
        int x = pl_tx[i], y = pl_ty[i];
        if (k == PL_TRAIL) { x = pl_x >> 8; y = pl_y >> 8; }
        thick_line(prevx, prevy, x, y, 5, C_BLACK);
        prevx = x; prevy = y;
    }
    prevx = 0; prevy = pl_ty[(pl_head + 1) % PL_TRAIL];
    for (int k = 1; k <= PL_TRAIL; k++) {
        int i = (pl_head + k) % PL_TRAIL;
        int x = pl_tx[i], y = pl_ty[i];
        if (k == PL_TRAIL) { x = pl_x >> 8; y = pl_y >> 8; }
        thick_line(prevx, prevy, x, y, 2, C_DGRAY);
        prevx = x; prevy = y;
    }
    // plug
    int x = pl_x >> 8, y = pl_y >> 8;
    if (m_result <= 0 || m_t - m_rest < 2) {
        fill_rect(x + 8, y - 6, 8, 3, C_GOLD);
        fill_rect(x + 8, y + 3, 8, 3, C_GOLD);
    }
    rect_o(x - 8, y - 9, 16, 18, C_DGRAY);
    googly(x - 2, y - 2, 3, 200, 0);
    googly(x + 4, y - 2, 3, 200, 0);
    // spark hazard
    if (m_diff >= 1) {
        int zx = pl_zx + (icos(pl_za) * 30 >> 8), zy = pl_zy + (isin(pl_za) * 30 >> 8);
        for (int i = 0; i < 6; i++) {
            int a = m_t * 20 + i * 43;
            thick_line(zx, zy, zx + (icos(a) * 12 >> 8), zy + (isin(a) * 12 >> 8), 2, (i & 1) ? C_YELLOW : C_CYAN);
        }
        blob(zx, zy, 5, 5, C_WHITE);
    }
    if (m_result > 0) burst(sx, sy, 6, m_t - m_rest, C_YELLOW, C_CYAN);
}

// ======================================================================= BOSS: BLAST!
// Flying toast vs. the Evil Microwave.
#define NSHOT 8
#define NEB 24
#define NEN 8
static int bt_x, bt_y, bt_hp, bt_inv, bt_cool, bt_phase, bt_wave, bt_spawn, bt_bx, bt_by, bt_bhp, bt_bmax, bt_bt, bt_flash, bt_dead;
static s16 sh_x[NSHOT], sh_y[NSHOT];
static u8 sh_on[NSHOT];
static int eb_x[NEB], eb_y[NEB], eb_vx[NEB], eb_vy[NEB];
static u8 eb_on[NEB];
static int en_x[NEN], en_y[NEN], en_t[NEN], en_base[NEN];
static u8 en_on[NEN];

static void blast_init(void) {
    bt_x = FX(40); bt_y = FX(80); bt_hp = 3; bt_inv = 0; bt_cool = 0;
    bt_phase = 0; bt_wave = 0; bt_spawn = 30;
    bt_bx = FX(280); bt_by = FX(70); bt_bmax = 36 + m_diff * 10; bt_bhp = bt_bmax; bt_bt = 0; bt_flash = 0; bt_dead = 0;
    for (int i = 0; i < NSHOT; i++) sh_on[i] = 0;
    for (int i = 0; i < NEB; i++) eb_on[i] = 0;
    for (int i = 0; i < NEN; i++) en_on[i] = 0;
}

static void eb_fire(int x, int y, int ang, int spd) {
    for (int i = 0; i < NEB; i++) if (!eb_on[i]) {
        eb_on[i] = 1; eb_x[i] = x; eb_y[i] = y;
        eb_vx[i] = icos(ang) * spd >> 8; eb_vy[i] = isin(ang) * spd >> 8;
        return;
    }
}

static void player_hit(void) {
    if (bt_inv) return;
    bt_hp--; bt_inv = 70;
    sfx(SFX_HURT);
    if (bt_hp <= 0) { micro_lose(); sfx(SFX_BOOM); }
}

static void blast_update(void) {
    if (bt_inv) bt_inv--;
    if (bt_flash) bt_flash--;
    if (m_result) { if (bt_dead) bt_dead++; return; }
    // player
    int s = 520;
    if (HELD(KEY_LEFT)) bt_x -= s;
    if (HELD(KEY_RIGHT)) bt_x += s;
    if (HELD(KEY_UP)) bt_y -= s;
    if (HELD(KEY_DOWN)) bt_y += s;
    bt_x = clamp(bt_x, FX(12), FX(200));
    bt_y = clamp(bt_y, FX(22), FX(150));
    if (bt_cool) bt_cool--;
    if (HELD(KEY_A) && !bt_cool) {
        for (int i = 0; i < NSHOT; i++) if (!sh_on[i]) {
            sh_on[i] = 1; sh_x[i] = (bt_x >> 8) + 12; sh_y[i] = bt_y >> 8;
            bt_cool = 9; sfx(SFX_SHOOT);
            break;
        }
    }
    int px = bt_x >> 8, py = bt_y >> 8;
    for (int i = 0; i < NSHOT; i++) if (sh_on[i]) {
        sh_x[i] += 5;
        if (sh_x[i] > 244) sh_on[i] = 0;
    }
    // phase 0: fork waves
    if (bt_phase == 0) {
        if (--bt_spawn <= 0 && bt_wave < 14) {
            for (int i = 0; i < NEN; i++) if (!en_on[i]) {
                en_on[i] = 1; en_x[i] = FX(250); en_base[i] = rrange(30, 140); en_t[i] = rnd(256);
                en_y[i] = en_base[i];
                break;
            }
            bt_wave++;
            bt_spawn = 26 - m_diff * 4;
        }
        int alive = 0;
        for (int i = 0; i < NEN; i++) if (en_on[i]) {
            alive = 1;
            en_x[i] -= 300 + m_diff * 60;
            en_t[i] += 5;
            en_y[i] = en_base[i] + (isin(en_t[i]) * 22 >> 8);
            int ex = en_x[i] >> 8;
            if (ex < -20) en_on[i] = 0;
            for (int k = 0; k < NSHOT; k++) if (sh_on[k] && iabs(sh_x[k] - ex) < 10 && iabs(sh_y[k] - en_y[i]) < 8) {
                sh_on[k] = 0; en_on[i] = 0; sfx(SFX_POP);
            }
            if (en_on[i] && iabs(ex - px) < 12 && iabs(en_y[i] - py) < 10) { en_on[i] = 0; player_hit(); }
        }
        if (bt_wave >= 14 && !alive) { bt_phase = 1; sfx(SFX_BOING); }
    } else {
        // boss microwave
        if (bt_bx > FX(190)) bt_bx -= 128;
        bt_bt++;
        bt_by = FX(80) + isin(bt_bt * 2) * 46;
        int bx = bt_bx >> 8, by = bt_by >> 8;
        static const u8 RATE[3] = {56, 46, 38};
        if (bt_bt % RATE[m_diff] == 0) {
            int aim = iatan2(py - by, px - bx);
            int n = m_diff == 2 ? 5 : 3;
            for (int k = 0; k < n; k++) eb_fire(FX(bx - 20), FX(by), aim + (k - n / 2) * 14, 400 + m_diff * 60);
            sfx(SFX_POP);
        }
        if (bt_bt % 150 == 75) eb_fire(FX(bx - 20), FX(by + 10), 128, 640);
        for (int k = 0; k < NSHOT; k++) if (sh_on[k] && iabs(sh_x[k] - bx) < 26 && iabs(sh_y[k] - by) < 22) {
            sh_on[k] = 0; bt_bhp--; bt_flash = 4; sfx(SFX_HIT);
            if (bt_bhp <= 0) { bt_dead = 1; micro_win(); sfx(SFX_BOOM); }
        }
        if (iabs(bx - px) < 30 && iabs(by - py) < 24) player_hit();
    }
    for (int i = 0; i < NEB; i++) if (eb_on[i]) {
        eb_x[i] += eb_vx[i]; eb_y[i] += eb_vy[i];
        int x = eb_x[i] >> 8, y = eb_y[i] >> 8;
        if (x < -8 || x > 248 || y < -8 || y > 168) { eb_on[i] = 0; continue; }
        if (iabs(x - px) < 9 && iabs(y - py) < 8) { eb_on[i] = 0; player_hit(); }
    }
}

static void blast_draw(void) {
    stars_bg(m_t, 4);
    // floating kitchen tiles
    for (int i = 0; i < 4; i++) {
        int x = ((i * 70 - m_t) % 300 + 300) % 300 - 30, y = 20 + i * 36;
        fill_rect(x, y, 12, 12, C_DSEA);
    }
    // enemies: flying forks
    for (int i = 0; i < NEN; i++) if (en_on[i]) {
        int x = en_x[i] >> 8, y = en_y[i];
        thick_line(x, y, x + 14, y, 3, C_LGRAY);
        for (int k = -1; k <= 1; k++) thick_line(x - 8, y + k * 4, x, y + k * 3, 1, C_LGRAY);
        googly(x + 6, y - 5, 3, -200, 0);
    }
    // boss
    if (bt_phase == 1) {
        int bx = bt_bx >> 8, by = bt_by >> 8;
        if (bt_dead) {
            burst(bx, by, 10, bt_dead, C_ORANGE, C_YELLOW);
            splat(bx, by, 14 + (bt_dead < 20 ? bt_dead : 20), C_ORANGE, 1);
            splat(bx, by, 10, C_YELLOW, 4);
        } else {
            int c = bt_flash ? C_WHITE : C_LGRAY;
            rect_o(bx - 30, by - 24, 60, 46, c);
            fill_rect(bx - 26, by - 18, 34, 34, C_BLACK);
            fill_rect(bx - 24, by - 16, 30, 30, ((m_t >> 3) & 1) ? C_ORANGE : C_GOLD);
            fill_ellipse(bx - 9, by + 8, 10 - ((m_t >> 2) & 3), 3, C_WHITE);
            fill_rect(bx + 12, by - 18, 14, 34, C_GRAY);
            googly(bx + 16, by - 10, 4, -256, 0);
            googly(bx + 23, by - 10, 4, -256, 0);
            thick_line(bx + 11, by - 18, bx + 19, by - 14, 2, C_BLACK);
            thick_line(bx + 28, by - 18, bx + 20, by - 14, 2, C_BLACK);
            for (int i = 0; i < 3; i++) fill_rect(bx + 15 + (i & 1) * 6, by + 2 + i * 4, 4, 2, C_GREEN);
        }
        fill_rect(60, 4, 120, 6, C_BLACK);
        fill_rect(61, 5, bt_bhp * 118 / bt_bmax, 4, C_RED);
        text(26, 3, "BOSS", C_WHITE, 1);
    }
    // enemy bullets: popcorn
    for (int i = 0; i < NEB; i++) if (eb_on[i]) {
        int x = eb_x[i] >> 8, y = eb_y[i] >> 8;
        fill_circle(x, y, 4, C_BLACK);
        fill_circle(x, y, 3, C_CREAM);
        fill_circle(x + 1, y + 1, 1, C_YELLOW);
    }
    // shots: butter pats
    for (int i = 0; i < NSHOT; i++) if (sh_on[i]) { fill_rect(sh_x[i] - 4, sh_y[i] - 2, 8, 5, C_BLACK); fill_rect(sh_x[i] - 3, sh_y[i] - 1, 6, 3, C_YELLOW); }
    // player toast
    int px = bt_x >> 8, py = bt_y >> 8;
    if (!(bt_inv && ((m_t >> 2) & 1)) && !(m_result < 0)) {
        fill_tri(px - 12, py + 2, px - 20 - ((m_t >> 1) & 1) * 5, py + 6, px - 12, py + 8, C_ORANGE);
        rect_o(px - 10, py - 8, 20, 16, C_TOAST2);
        blob(px - 5, py - 9, 5, 3, C_TOAST2);
        blob(px + 5, py - 9, 5, 3, C_TOAST2);
        fill_rect(px - 9, py - 8, 18, 4, C_TOAST2);
        googly(px - 2, py - 2, 3, 200, 0);
        googly(px + 5, py - 2, 3, 200, 0);
    }
    for (int i = 0; i < 3; i++) blob(8 + i * 12, 151, 4, 4, i < bt_hp ? C_RED : C_DGRAY);
    if (bt_phase == 0 && m_t > 60 && m_t < 120) text_c(120, 120, "HOLD A TO FIRE!", C_YELLOW, C_BLACK, 1);
    if (m_result > 0) text_c(120, 40, "DEFROSTED!", C_YELLOW, C_BLACK, 3);
}

const Micro M_TOAST = {"TOAST!", "GOLDEN TOAST",     HOST_TOAST, CT_A | CT_HOLD, 8, 0, toast_init, toast_update, toast_draw};
const Micro M_LAND  = {"LAND!",  "TOASTER LANDER",   HOST_TOAST, CT_A | CT_HOLD, 8, 0, land_init, land_update, land_draw};
const Micro M_SPOT  = {"SPOT!",  "ODD BOT OUT",      HOST_TOAST, CT_DPAD | CT_A, 8, 0, spot_init, spot_update, spot_draw};
const Micro M_PLUG  = {"PLUG!",  "PLUG IT IN",       HOST_TOAST, CT_DPAD, 8, 0, plug_init, plug_update, plug_draw};
const Micro M_BLAST = {"BLAST!", "MICROWAVE MENACE", HOST_TOAST, CT_DPAD | CT_A, 0, MF_BOSS, blast_init, blast_update, blast_draw};
