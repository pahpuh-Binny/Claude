// GRANNY KICKS' channel: sports.
#include "game.h"
#define FX(n) ((n) << 8)

static void crowd_face(int x, int y, int r, int i) {
    static const u8 SH[6] = {C_RED, C_YELLOW, C_LIME, C_PINK, C_CYAN, C_ORANGE};
    fill_circle(x, y, 6, SH[(i + r * 2) % 6]);
    fill_rect(x - 2, y - 2, 2, 2, C_BLACK);
    fill_rect(x + 2, y - 2, 2, 2, C_BLACK);
}
// The stands. all = 1 draws everyone sitting; all = 0 redraws only the fans hopping right now.
static void crowd(int y0, int t, int all) {
    if (all) fill_rect(0, 0, 240, y0, C_NAVY);
    int beat = t >> 3;
    for (int r = 0; r < 3; r++)
        for (int i = 0; i < 17; i++) {
            int x = i * 15 + (r & 1) * 7, y = 8 + r * 12;
            if (y > y0 - 6) continue;
            int hop = (i + r + beat) % 5 == 0;
            if (all) crowd_face(x, y, r, i);
            else if (hop) {
                fill_rect(x - 6, y - 9, 13, 15, C_NAVY);
                crowd_face(x, y - 3, r, i);
            }
        }
}

// ======================================================================= KICK!
// Time the swinging aim arrow to shoot past the penguin goalie.
static int kk_aim, kk_spd, kk_shot, kk_st, kk_tx, kk_gx, kk_gph, kk_gspd, kk_gw, kk_res;

static void kick_init(void) {
    static const u8 SPD[3] = {4, 5, 7};
    static const u8 GS[3] = {2, 3, 4};
    static const u8 GW[3] = {18, 20, 22};
    kk_aim = rnd(256); kk_spd = SPD[m_diff];
    kk_shot = 0; kk_st = 0; kk_res = 0;
    kk_gph = rnd(256); kk_gspd = GS[m_diff]; kk_gw = GW[m_diff];
    kk_gx = 120;
}

static void kick_update(void) {
    if (!kk_res) {
        kk_gph += kk_gspd;
        kk_gx = 120 + (isin(kk_gph) * 52 >> 8);
    }
    if (!kk_shot) {
        kk_aim += kk_spd;
        if (!m_result && HIT(KEY_A)) {
            kk_shot = 1; kk_st = 0;
            kk_tx = 120 + (isin(kk_aim) * 84 >> 8);
            sfx(SFX_HIT);
        }
    } else if (!kk_res) {
        if (++kk_st >= 18) {
            int in = kk_tx > 54 && kk_tx < 186;
            int blocked = iabs(kk_tx - kk_gx) < kk_gw + 6;
            if (in && !blocked) { kk_res = 1; micro_win(); sfx(SFX_DING); }
            else { kk_res = 2; micro_lose(); sfx(SFX_BOING); }
        }
    } else kk_st++;
}

static void penguin(int x, int y, int happy, int sad) {
    int fl = happy ? 8 : 0;
    thick_line(x - 14, y, x - 26, y - 8 - fl, 6, C_BLACK);
    thick_line(x + 14, y, x + 26, y - 8 - fl, 6, C_BLACK);
    blob(x, y, 15, 18, C_BLACK);
    fill_ellipse(x, y + 4, 10, 13, C_WHITE);
    googly(x - 5, y - 8, 4, 0, sad ? 200 : 0);
    googly(x + 5, y - 8, 4, 0, sad ? 200 : 0);
    fill_tri(x - 4, y - 2, x + 4, y - 2, x, y + 4, C_ORANGE);
    blob(x - 7, y + 19, 5, 2, C_ORANGE);
    blob(x + 7, y + 19, 5, 2, C_ORANGE);
}

static void kick_draw(void) {
    if (!bg_cached(1)) {
        crowd(36, 0, 1);
        for (int i = 0; i < 6; i++) fill_rect(0, 36 + i * 21, 240, 21, (i & 1) ? C_GREEN : C_LIME);
        // goal
        rect_o(50, 24, 140, 44, C_WHITE);
        for (int i = 0; i < 14; i++) fill_rect(54 + i * 10, 28, 1, 40, C_LGRAY);
        for (int i = 0; i < 4; i++) fill_rect(54, 32 + i * 10, 132, 1, C_LGRAY);
        fill_rect(50, 24, 140, 3, C_WHITE);
        fill_rect(50, 24, 3, 44, C_WHITE);
        fill_rect(187, 24, 3, 44, C_WHITE);
        bg_store(1);
    }
    crowd(36, m_t, 0);
    rect_o(50, 24, 140, 2, C_WHITE);   // keep the crossbar on top of hopping fans
    // goalie
    int dive = (kk_res == 2) ? (kk_tx - kk_gx) / 2 : 0;
    penguin(kk_gx + dive, 50, kk_res == 2, kk_res == 1);
    // ball
    int bx, by, br;
    if (!kk_shot) { bx = 120; by = 128; br = 9; }
    else if (kk_res != 2 || kk_st < 18) {
        int s = kk_st > 18 ? 18 : kk_st;
        bx = 120 + (kk_tx - 120) * s / 18;
        by = 128 - (128 - 46) * s / 18 - (isin(s * 7) * 10 >> 8);
        br = 9 - s * 4 / 18;
        if (kk_res == 1) { by = 46 + (kk_st - 18) / 3; }
    } else {
        int k = kk_st - 18;
        bx = kk_tx + k * 3 * (kk_tx < 120 ? -1 : 1);
        by = 46 + k * 4;
        br = 6;
    }
    blob(bx, by, br, br, C_WHITE);
    fill_circle(bx, by, br / 3 + 1, C_BLACK);
    fill_circle(bx - br / 2 - 1, by - br / 2, br / 4 + 1, C_BLACK);
    fill_circle(bx + br / 2 + 1, by + br / 3, br / 4 + 1, C_BLACK);
    // aim arrow
    if (!kk_shot) {
        int tx = 120 + (isin(kk_aim) * 84 >> 8);
        int ex = 120 + (tx - 120) * 40 / 82, ey = 128 - 40;
        thick_line(120, 116, ex, ey, 6, C_BLACK);
        thick_line(120, 116, ex, ey, 3, C_YELLOW);
        int ang = iatan2(ey - 116, ex - 120);
        fill_tri(ex + (icos(ang) * 9 >> 8), ey + (isin(ang) * 9 >> 8), ex + (icos(ang + 80) * 8 >> 8), ey + (isin(ang + 80) * 8 >> 8),
                 ex + (icos(ang - 80) * 8 >> 8), ey + (isin(ang - 80) * 8 >> 8), C_RED);
    }
    // sneaker
    int kick = kk_shot && kk_st < 6 ? 8 : 0;
    blob(96 - kick, 140 - kick, 16, 9, C_WHITE);
    fill_rect(84 - kick, 146 - kick, 30, 3, C_RED);
    fill_rect(88 - kick, 134 - kick, 3, 3, C_BLACK);
    fill_rect(96 - kick, 134 - kick, 3, 3, C_BLACK);
    if (kk_res == 1 && ((m_t >> 2) & 1)) text_c(120, 76, "GOOOAL!", C_YELLOW, C_BLACK, 3);
}

// ======================================================================= SHOOT!
// Stop the power meter in the sweet spot.
static int sh_v, sh_dir, sh_spd, sh_z0, sh_zw, sh_lock, sh_t, sh_kind;

static void shoot_init(void) {
    static const u8 SPD[3] = {5, 7, 9};
    static const u8 ZW[3] = {64, 48, 36};
    sh_v = rnd(200); sh_dir = 1; sh_spd = SPD[m_diff];
    sh_zw = ZW[m_diff];
    sh_z0 = rrange(80, 250 - sh_zw);
    sh_lock = 0; sh_t = 0; sh_kind = 0;
}

static void shoot_update(void) {
    if (!sh_lock) {
        sh_v += sh_dir * sh_spd;
        if (sh_v >= 255) { sh_v = 255; sh_dir = -1; }
        if (sh_v <= 0) { sh_v = 0; sh_dir = 1; }
        if (!m_result && HIT(KEY_A)) {
            sh_lock = 1;
            sfx(SFX_JUMP);
            if (sh_v >= sh_z0 && sh_v <= sh_z0 + sh_zw) { sh_kind = 0; micro_win(); }
            else { sh_kind = sh_v < sh_z0 ? 1 : 2; micro_lose(); }
        }
    } else {
        sh_t++;
        if (sh_t == 30) sfx(sh_kind == 0 ? SFX_DING : SFX_BOING);
    }
}

static void shoot_draw(void) {
    static const u8 SKY[5] = {C_DPURPLE, C_PURPLE, C_MAGENTA, C_PINK, C_SALMON};
    hbands(0, 110, SKY, 5);
    for (int i = 0; i < 9; i++) {
        int h = 20 + ((i * 37) % 30);
        fill_rect(i * 28, 110 - h, 24, h, C_NIGHT);
        for (int w = 0; w < 3; w++) fill_rect(i * 28 + 4 + w * 7, 110 - h + 6, 3, 3, ((i + w) % 3) ? C_YELLOW : C_NIGHT);
    }
    fill_rect(0, 110, 240, 50, C_BRICK);
    fill_rect(0, 110, 240, 2, C_WHITE);
    fill_ellipse(120, 140, 60, 10, C_BROWN);
    // hoop
    rect_o(210, 22, 8, 100, C_GRAY);
    rect_o(178, 20, 34, 26, C_WHITE);
    rect_o(188, 30, 14, 10, C_WHITE);
    fill_rect(186, 28, 18, 2, C_RED);
    int sw = (sh_lock && sh_kind == 0 && sh_t > 28 && sh_t < 40) ? 3 : 0;
    for (int i = 0; i < 5; i++) thick_line(176 + i * 5, 52, 179 + i * 3 + sw, 66, 1, C_WHITE);
    fill_ellipse(188, 50, 14, 3, C_BLACK);
    fill_ellipse(188, 50, 12, 2, C_ORANGE);
    // meter
    rect_o(10, 20, 14, 104, C_DGRAY);
    int zy = 124 - (sh_z0 + sh_zw) * 104 / 256, zh = sh_zw * 104 / 256;
    fill_rect(10, zy, 14, zh, C_LIME);
    int my = 124 - sh_v * 104 / 256;
    fill_tri(26, my, 34, my - 5, 34, my + 5, C_YELLOW);
    fill_rect(8, my - 1, 18, 3, C_WHITE);
    // ball path
    int bx, by;
    if (!sh_lock) { bx = 60; by = 98 - (isin(m_t * 12) >> 6); }
    else {
        int t = sh_t;
        int ex = sh_kind == 0 ? 188 : sh_kind == 1 ? 150 : 206;
        int ey = sh_kind == 0 ? 50 : sh_kind == 1 ? 112 : 34;
        int pk = sh_kind == 1 ? 40 : 70;
        if (t <= 30) {
            bx = 60 + (ex - 60) * t / 30;
            by = 98 + (ey - 98) * t / 30 - pk * (t * (30 - t)) / 225;
        } else {
            int k = t - 30;
            if (sh_kind == 0) { bx = 188; by = 50 + k * 3; }
            else if (sh_kind == 1) { bx = 150 - k; by = 112 + (k < 6 ? -k : k - 12); }
            else { bx = 206 + k * 3; by = 34 - k * 2 + (k * k) / 8; }
        }
    }
    blob(bx, by, 9, 9, C_ORANGE);
    line(bx - 9, by, bx + 9, by, C_BLACK);
    line(bx, by - 9, bx, by + 9, C_BLACK);
    googly(bx - 3, by - 3, 3, 0, sh_lock ? -200 : 100);
    googly(bx + 3, by - 3, 3, 0, sh_lock ? -200 : 100);
    if (sh_lock) fill_circle(bx, by + 4, 2, C_BLACK);
    // hand
    if (!sh_lock || sh_t < 6) {
        blob(52, 112, 12, 10, C_SKIN);
        fill_rect(40, 118, 24, 10, C_SKIN);
        rect_o(40, 126, 24, 8, C_RED);
    }
    if (sh_lock && sh_kind == 0 && sh_t > 30 && ((m_t >> 2) & 1)) text_c(120, 60, "SWISH!", C_YELLOW, C_BLACK, 3);
    if (sh_lock && sh_kind && sh_t > 30) text_c(100, 60, sh_kind == 1 ? "AIRBALL!" : "CLANK!", C_WHITE, C_BLACK, 2);
}

// ======================================================================= HURDLE!
// The ostrich runs on its own - jump the hurdles!
#define NHUR 5
static int hu_y, hu_vy, hu_scroll, hu_spd, hu_n, hu_x[NHUR], hu_trip, hu_tt;

static void hurdle_init(void) {
    static const u16 SPD[3] = {700, 800, 900};
    hu_y = 0; hu_vy = 0; hu_scroll = 0; hu_spd = SPD[m_diff];
    hu_n = 3 + m_diff;
    int x = 230;
    for (int i = 0; i < hu_n; i++) { hu_x[i] = x; x += rrange(120, 170) - m_diff * 10; }
    hu_trip = 0; hu_tt = 0;
}

static void hurdle_update(void) {
    if (hu_trip) { hu_tt++; return; }
    hu_scroll += hu_spd;
    if (hu_y < 0 || hu_vy < 0) {
        hu_vy += 90;
        hu_y += hu_vy;
        if (hu_y >= 0) { hu_y = 0; hu_vy = 0; }
    } else if (!m_result && HIT(KEY_A)) { hu_vy = -1300; sfx(SFX_JUMP); }
    int sc = hu_scroll >> 8;
    for (int i = 0; i < hu_n; i++) {
        int x = hu_x[i] - sc;
        if (x > 52 && x < 66 && (hu_y >> 8) > -20) { hu_trip = 1; micro_lose(); sfx(SFX_HURT); }
    }
}

static void ostrich(int x, int y, int t, int air, int fallen) {
    if (fallen) {
        blob(x + 10, y - 6, 18, 10, C_BLACK);
        thick_line(x + 26, y - 6, x + 44, y, 4, C_PINK);
        blob(x + 46, y, 6, 5, C_PINK);
        googly(x + 46, y - 1, 3, isin(t * 30), icos(t * 30));
        for (int i = 0; i < 3; i++) draw_star(x + 30 + i * 12, y - 22 + (isin(t * 10 + i * 80) >> 6), 5, C_YELLOW, t * 6);
        thick_line(x, y, x - 14, y - 10, 3, C_PINK);
        thick_line(x + 4, y, x - 10, y - 16, 3, C_PINK);
        return;
    }
    int ph = t * 24;
    int l1 = air ? 6 : isin(ph) * 9 >> 8, l2 = air ? -6 : -l1;
    thick_line(x - 2, y - 20, x - 2 + l1, y - 4, 3, C_PINK);
    thick_line(x + 4, y - 20, x + 4 + l2, y - 4, 3, C_PINK);
    blob(x - 2 + l1, y - 2, 5, 3, C_WHITE);
    blob(x + 4 + l2, y - 2, 5, 3, C_WHITE);
    blob(x, y - 28, 16, 11, C_BLACK);
    for (int i = 0; i < 3; i++) fill_circle(x - 14 + i * 3, y - 32 + i * 3, 4, C_DGRAY);
    thick_line(x + 10, y - 32, x + 16, y - 56, 5, C_PINK);
    blob(x + 18, y - 58, 7, 6, C_PINK);
    fill_rect(x + 12, y - 63, 13, 3, C_RED);
    googly(x + 20, y - 60, 3, 200, 0);
    fill_tri(x + 24, y - 58, x + 33, y - 56, x + 24, y - 54, C_ORANGE);
}

static void hurdle_draw(void) {
    gfx_clear(C_SKY);
    blob(36, 22, 12, 12, C_YELLOW);
    int sc = hu_scroll >> 8;
    for (int i = 0; i < 6; i++) {
        int x = ((i * 60 - sc / 3) % 360 + 360) % 360 - 60;
        fill_ellipse(x, 40 + (i % 2) * 10, 20, 8, C_WHITE);
        fill_ellipse(x + 14, 36 + (i % 2) * 10, 14, 7, C_WHITE);
    }
    // bleachers
    fill_rect(0, 64, 240, 40, C_DGRAY);
    for (int i = 0; i < 4; i++) fill_rect(0, 66 + i * 10, 240, 2, C_GRAY);
    for (int i = 0; i < 20; i++) {
        int x = ((i * 23 - sc / 2) % 460 + 460) % 460 - 10;
        fill_circle(x, 72 + (i % 3) * 10 - (((i + (m_t >> 3)) % 4) == 0 ? 2 : 0), 4, C_RB0 + (i & 7));
    }
    // track
    fill_rect(0, 104, 240, 56, C_BRICK);
    fill_rect(0, 104, 240, 2, C_WHITE);
    fill_rect(0, 140, 240, 2, C_WHITE);
    for (int i = 0; i < 9; i++) fill_rect(((i * 40 - sc) % 360 + 360) % 360 - 40, 122, 20, 2, C_SALMON);
    // hurdles
    for (int i = 0; i < hu_n; i++) {
        int x = hu_x[i] - sc;
        if (x < -20 || x > 260) continue;
        fill_rect(x - 1, 112, 3, 22, C_BLACK);
        fill_rect(x + 7, 116, 3, 18, C_BLACK);
        rect_o(x - 4, 110, 16, 5, C_WHITE);
        fill_rect(x, 110, 4, 5, C_RED);
        fill_rect(x + 8, 110, 4, 5, C_RED);
    }
    ostrich(54, 132 + (hu_y >> 8), m_t, hu_y < 0, hu_trip);
}

// ======================================================================= LIFT!
// Alternate LEFT and RIGHT to help the ant lift the giant barbell.
static int lf_h, lf_last, lf_add, lf_grav, lf_done, lf_shake;

static void lift_init(void) {
    static const u8 ADD[3] = {24, 22, 20};
    static const u8 GR[3] = {3, 4, 5};
    lf_h = 0; lf_last = 0; lf_add = ADD[m_diff]; lf_grav = GR[m_diff]; lf_done = 0; lf_shake = 0;
}

static void lift_update(void) {
    if (lf_shake) lf_shake--;
    if (lf_done || m_result) return;
    int k = HIT(KEY_LEFT) ? 1 : HIT(KEY_RIGHT) ? 2 : 0;
    if (k && k != lf_last) { lf_h += lf_add * 4; lf_last = k; lf_shake = 4; sfx(SFX_PUMP); }
    lf_h -= lf_grav;
    if (lf_h < 0) lf_h = 0;
    if (lf_h >= 1024) { lf_h = 1024; lf_done = 1; micro_win(); sfx(SFX_DING); }
}

static void lift_draw(void) {
    bg_rays(120, 40, C_DPURPLE, C_NAVY, 12, m_t);
    fill_tri(120, 0, 40, 160, 200, 160, C_LPURPLE);
    fill_rect(0, 132, 240, 28, C_BLACK);
    fill_rect(0, 134, 240, 26, C_BROWN);
    for (int i = 0; i < 8; i++) fill_rect(i * 32, 134, 2, 26, C_DBROWN);
    int h = lf_h;
    int by = 116 - h * 74 / 1024 + (lf_shake ? (isin(m_t * 60) >> 7) : 0);
    int ax = 120, ay = 122;
    // ant
    for (int i = 0; i < 3; i++) {
        thick_line(ax - 8 + i * 8, ay + 4, ax - 14 + i * 12, ay + 12, 2, C_BLACK);
    }
    blob(ax + 10, ay + 2, 10, 7, C_DRED);
    blob(ax, ay - 2, 6, 6, C_DRED);
    blob(ax - 10, ay - 10, 8, 8, C_DRED);
    thick_line(ax - 14, ay - 16, ax - 20, ay - 26, 1, C_BLACK);
    thick_line(ax - 8, ay - 17, ax - 6, ay - 27, 1, C_BLACK);
    googly(ax - 14, ay - 12, 3, 0, lf_done ? -256 : -150);
    googly(ax - 7, ay - 12, 3, 0, lf_done ? -256 : -150);
    if (lf_done) grin(ax - 10, ay - 6, 4, 3, 0);
    else fill_rect(ax - 13, ay - 5, 6, 2, C_BLACK);
    // arms to bar
    thick_line(ax - 4, ay - 4, ax - 18, by, 2, C_DRED);
    thick_line(ax + 2, ay - 4, ax + 18, by, 2, C_DRED);
    // sweat
    if (!lf_done) for (int i = 0; i < 2; i++) fill_circle(ax - 22 + i * 26, ay - 18 + ((m_t + i * 7) % 14), 2, C_SKY);
    // barbell
    thick_line(40, by, 200, by, 5, C_BLACK);
    fill_rect(40, by - 1, 160, 2, C_LGRAY);
    for (int s = -1; s <= 1; s += 2) {
        int px = 120 + s * 64;
        rect_o(px - 6, by - 22, 12, 44, C_RED);
        rect_o(px + s * 12 - 5, by - 16, 10, 32, C_BLUE);
        googly(px, by - 8, 4, 0, 200);
    }
    // prompts
    int want = lf_last == 1 ? 2 : 1;
    if (!lf_done) {
        text_o(20, 60, "}", want == 1 ? C_YELLOW : C_DGRAY, C_BLACK, 4);
        text_o(196, 60, "~", want == 2 ? C_YELLOW : C_DGRAY, C_BLACK, 4);
    } else {
        draw_star(60, 40, 12, C_YELLOW, m_t * 4);
        draw_star(180, 40, 12, C_YELLOW, -m_t * 4);
        text_c(120, 8, "TA-DA!", C_YELLOW, C_BLACK, 3);
    }
    // power bar
    if (!lf_done) {
        rect_o(70, 6, 100, 6, C_DGRAY);
        fill_rect(70, 6, h * 100 / 1024, 6, C_LIME);
    }
}

// ======================================================================= BOSS: RACE!
// Roller-skate race against Granny. Alternate LEFT/RIGHT, jump cones with A.
#define RC_LEN 1800
#define NOBS 8
static int rc_px, rc_pv, rc_last, rc_py, rc_vy, rc_fall, rc_gx, rc_gv, rc_obs[NOBS], rc_kind[NOBS], rc_fin;

static void race_init(void) {
    rc_px = FX(20); rc_pv = 0; rc_last = 0; rc_py = 0; rc_vy = 0; rc_fall = 0;
    rc_gx = FX(20); rc_gv = 0; rc_fin = 0;
    int x = 200;
    for (int i = 0; i < NOBS; i++) { rc_obs[i] = x; rc_kind[i] = rnd(2); x += rrange(170, 230); }
}

static void race_update(void) {
    if (rc_fin) { rc_fin++; rc_pv = rc_pv * 15 / 16; rc_px += rc_pv; rc_gx += 300; return; }
    static const u16 GS[3] = {430, 480, 540};   // Granny: beatable at about 5, 6 and 7 taps a second
    int gsp = GS[m_diff] + (isin(m_t * 2) * 60 >> 8);
    rc_gx += gsp;
    if (rc_fall) {
        rc_fall--;
        rc_pv = 0;
    } else {
        int k = HIT(KEY_LEFT) ? 1 : HIT(KEY_RIGHT) ? 2 : 0;
        if (k && k != rc_last) { rc_pv += 150; rc_last = k; }
        else if (k) rc_pv += 30;
        if (rc_pv > 1100) rc_pv = 1100;
        rc_pv -= rc_pv / 48 + 2;
        if (rc_pv < 0) rc_pv = 0;
        if (rc_py == 0 && HIT(KEY_A)) { rc_vy = -1100; sfx(SFX_JUMP); }
    }
    if (rc_py < 0 || rc_vy < 0) {
        rc_vy += 80;
        rc_py += rc_vy;
        if (rc_py >= 0) { rc_py = 0; rc_vy = 0; }
    }
    rc_px += rc_pv;
    int px = rc_px >> 8;
    for (int i = 0; i < NOBS; i++) {
        if (rc_obs[i] > 0 && iabs(rc_obs[i] - px) < 8 && (rc_py >> 8) > -12 && !rc_fall) {
            rc_fall = 40;
            rc_obs[i] = -rc_obs[i];
            sfx(SFX_HURT);
        }
    }
    if ((rc_px >> 8) >= RC_LEN) { rc_fin = 1; micro_win(); sfx(SFX_DING); }
    else if ((rc_gx >> 8) >= RC_LEN) { rc_fin = 1; micro_lose(); sfx(SFX_BUZZ); }
}

static void mini_granny(int x, int y, int t) {
    int k = isin(t * 10) * 5 >> 8;
    thick_line(x - 3, y - 10, x - 6 + k, y - 2, 3, C_TEAL);
    thick_line(x + 3, y - 10, x + 6 - k, y - 2, 3, C_TEAL);
    blob(x - 6 + k, y, 6, 2, C_PINK);
    blob(x + 6 - k, y, 6, 2, C_PINK);
    blob(x, y - 18, 8, 10, C_TEAL);
    blob(x + 2, y - 33, 8, 8, C_SKIN);
    blob(x - 2, y - 43, 6, 4, C_LGRAY);
    fill_rect(x - 6, y - 37, 16, 3, C_RED);
    googly(x + 5, y - 33, 3, 200, 0);
    thick_line(x + 6, y - 20, x + 14, y - 24 - (k > 0 ? 4 : 0), 3, C_SKIN);
}

static void mini_blorpo(int x, int y, int t, int fallen) {
    if (fallen) {
        blob(x, y - 4, 14, 7, C_PURPLE);
        googly(x, y - 6, 5, isin(t * 30), icos(t * 30));
        draw_star(x - 10, y - 20, 4, C_YELLOW, t * 8);
        draw_star(x + 10, y - 22, 4, C_YELLOW, t * 8);
        return;
    }
    int k = isin(t * 12) * 5 >> 8;
    blob(x - 6 + k, y, 7, 3, C_RED);
    blob(x + 6 - k, y, 7, 3, C_RED);
    fill_circle(x - 10 + k, y + 3, 2, C_BLACK);
    fill_circle(x + 10 - k, y + 3, 2, C_BLACK);
    blob(x, y - 14, 12, 11, C_PURPLE);
    googly(x + 2, y - 16, 5, 200, 0);
    thick_line(x, y - 25, x - 4, y - 32, 2, C_BLACK);
    fill_circle(x - 4, y - 33, 2, C_LIME);
}

static void race_draw(void) {
    int cam = (rc_px >> 8) - 70;
    static const u8 SKY[4] = {C_SKY, C_CYAN, C_MINT, C_LEMON};
    hbands(0, 70, SKY, 4);
    for (int i = 0; i < 10; i++) {
        int x = ((i * 34 - cam / 4) % 340 + 340) % 340 - 30;
        int h = 18 + (i * 13) % 26;
        fill_rect(x, 70 - h, 28, h, (i & 1) ? C_STEEL : C_LGRAY);
    }
    fill_rect(0, 70, 240, 90, C_TAN);
    for (int i = 0; i < 12; i++) fill_rect(((i * 24 - cam) % 288 + 288) % 288 - 24, 70, 2, 90, C_BROWN);
    fill_rect(0, 104, 240, 3, C_WHITE);
    fill_rect(0, 70, 240, 2, C_BLACK);
    // finish line
    int fx = RC_LEN - cam;
    if (fx > -20 && fx < 260) {
        for (int y = 70; y < 160; y += 6) for (int k = 0; k < 2; k++) fill_rect(fx + k * 6, y, 6, 6, ((y / 6 + k) & 1) ? C_BLACK : C_WHITE);
        rect_o(fx - 2, 20, 4, 50, C_GRAY);
        text_o(fx - 20, 24, "FINISH", C_RED, C_BLACK, 1);
    }
    // obstacles (player lane)
    for (int i = 0; i < NOBS; i++) {
        int ox = (rc_obs[i] < 0 ? -rc_obs[i] : rc_obs[i]) - cam;
        if (ox < -20 || ox > 260) continue;
        if (rc_kind[i]) { tri_o(ox - 7, 140, ox + 7, 140, ox, 122, C_ORANGE); fill_rect(ox - 4, 132, 9, 3, C_WHITE); }
        else { fill_ellipse(ox, 138, 10, 3, C_BLACK); fill_ellipse(ox, 137, 8, 2, C_YELLOW); fill_rect(ox - 2, 132, 4, 5, C_YELLOW); }
        if (rc_obs[i] < 0) text(ox - 6, 112, "!", C_RED, 1);
    }
    mini_granny((rc_gx >> 8) - cam, 98, m_t);
    mini_blorpo(70, 140 + (rc_py >> 8), m_t * (rc_pv + 100) / 400, rc_fall > 0);
    if (rc_pv > 600 && !rc_fall) for (int i = 0; i < 3; i++) fill_rect(40 - i * 10, 120 + i * 6, 12, 2, C_WHITE);
    // progress bar
    fill_rect(20, 6, 200, 6, C_BLACK);
    fill_rect(21, 7, 198, 4, C_LGRAY);
    int gp = 20 + clamp((rc_gx >> 8) * 196 / RC_LEN, 0, 196), pp = 20 + clamp((rc_px >> 8) * 196 / RC_LEN, 0, 196);
    blob(gp, 9, 4, 4, C_TEAL);
    blob(pp, 9, 4, 4, C_PURPLE);
    text(222, 5, "F", C_BLACK, 1);
    if (m_t < 120) text_c(120, 24, "} ~  } ~  SKATE!", C_YELLOW, C_BLACK, 1);
    if (rc_fin && m_result > 0) text_c(120, 40, "YOU WIN!", C_YELLOW, C_BLACK, 3);
    if (rc_fin && m_result < 0) text_c(120, 40, "GRANNY WINS!", C_RED, C_BLACK, 2);
}

const Micro M_KICK   = {"KICK!",   "PENGUIN PENALTY", HOST_GRANNY, CT_A, 8, 0, kick_init, kick_update, kick_draw};
const Micro M_SHOOT  = {"SHOOT!",  "SUNSET HOOPS",    HOST_GRANNY, CT_A, 8, 0, shoot_init, shoot_update, shoot_draw};
const Micro M_HURDLE = {"HURDLE!", "OSTRICH DASH",    HOST_GRANNY, CT_A, 8, MF_SURVIVE, hurdle_init, hurdle_update, hurdle_draw};
const Micro M_LIFT   = {"LIFT!",   "MIGHTY ANT",      HOST_GRANNY, CT_LR, 8, 0, lift_init, lift_update, lift_draw};
const Micro M_RACE   = {"RACE!",   "GRANNY DERBY",    HOST_GRANNY, CT_LR | CT_A, 0, MF_BOSS, race_init, race_update, race_draw};
