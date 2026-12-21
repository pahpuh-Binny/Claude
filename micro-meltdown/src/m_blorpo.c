// BLORPO's channel: weird stuff.
#include "game.h"
#define FX(n) ((n) << 8)

// ======================================================================= SWAT!
// Swat the fly before the sleeping cyclops wakes up.
static int sw_fx, sw_fy, sw_fa, sw_sx, sw_sy, sw_swing, sw_splat, sw_spd;

static void swat_init(void) {
    static const short SPD[3] = {300, 430, 560};
    sw_fx = FX(rrange(40, 200));
    sw_fy = FX(rrange(24, 70));
    sw_fa = rnd(256);
    sw_sx = 120; sw_sy = 96;
    sw_swing = 0; sw_splat = 0;
    sw_spd = SPD[m_diff];
}

static void swat_update(void) {
    if (!sw_splat) {
        sw_fa += rrange(-18, 18);
        if (m_diff == 2 && rnd(40) == 0) sw_fa += 128;
        int x = sw_fx >> 8, y = sw_fy >> 8;
        if (x < 24 || x > 216 || y < 16 || y > 112) sw_fa = iatan2(FX(64) - sw_fy, FX(120) - sw_fx) + rrange(-20, 20);
        sw_fx += icos(sw_fa) * sw_spd >> 8;
        sw_fy += isin(sw_fa) * sw_spd >> 8;
    }
    if (sw_swing) sw_swing--;
    if (m_result) return;
    if (HELD(KEY_LEFT)) sw_sx -= 3;
    if (HELD(KEY_RIGHT)) sw_sx += 3;
    if (HELD(KEY_UP)) sw_sy -= 3;
    if (HELD(KEY_DOWN)) sw_sy += 3;
    sw_sx = clamp(sw_sx, 10, 230);
    sw_sy = clamp(sw_sy, 10, 130);
    if (HIT(KEY_A) && sw_swing == 0) { sw_swing = 12; sfx(SFX_WHOOSH); }
    if (sw_swing == 8) {
        int dx = (sw_fx >> 8) - sw_sx, dy = (sw_fy >> 8) - sw_sy;
        if (dx * dx + dy * dy < 18 * 18) { sw_splat = 1; micro_win(); sfx(SFX_SPLAT); }
        else sfx(SFX_HIT);
    }
}

static void draw_fly(int x, int y, int t) {
    int wf = (t >> 1) & 1;
    fill_ellipse(x - 5, y - 6 - wf * 2, 6, 3 + wf, C_BLACK);
    fill_ellipse(x - 5, y - 6 - wf * 2, 5, 2 + wf, C_SKY);
    fill_ellipse(x + 5, y - 6 - wf * 2, 6, 3 + wf, C_BLACK);
    fill_ellipse(x + 5, y - 6 - wf * 2, 5, 2 + wf, C_SKY);
    blob(x, y, 7, 5, C_DGRAY);
    fill_rect(x - 4, y + 1, 9, 2, C_GREEN);
    googly(x - 3, y - 2, 3, (t * 40) & 255 ? 100 : -100, 0);
    googly(x + 3, y - 2, 3, -60, 80);
}

static void swat_draw(void) {
    bg_pattern(PAT_VSTRIPE, C_LPINK, C_PEACH, 12, 0, 0);
    rect_o(16, 10, 56, 42, C_NAVY);
    fill_circle(54, 24, 9, C_LEMON);
    fill_circle(58, 21, 8, C_NAVY);
    fill_rect(42, 10, 3, 42, C_BLACK);
    fill_rect(16, 30, 56, 3, C_BLACK);
    // sleeping cyclops
    int br = isin(m_t * 4) >> 6;
    blob(120, 182, 122, 66 + br, C_LIME);
    fill_ellipse(70, 140, 12, 6, C_PINK);
    fill_ellipse(170, 140, 12, 6, C_PINK);
    int waking = !m_result && m_t > m_len - 50;
    int ey = 134;
    if (m_result < 0 || (waking && ((m_t >> 2) & 1))) {
        googly(120, ey, 16, 0, -200);
        thick_line(98, ey - 22, 140, ey - 14, 5, C_BLACK);
    } else {
        thick_line(100, ey - 2, 110, ey + 4, 4, C_BLACK);
        thick_line(110, ey + 4, 130, ey + 4, 4, C_BLACK);
        thick_line(130, ey + 4, 140, ey - 2, 4, C_BLACK);
        for (int i = 0; i < 3; i++) thick_line(108 + i * 12, ey + 6, 106 + i * 12, ey + 11, 2, C_BLACK);
        int bub = 3 + ((isin(m_t * 5) + 256) >> 6);
        blob(146, 150, bub, bub, C_CYAN);
        fill_rect(143, 148 - bub / 2, 2, 2, C_WHITE);
        int zy = (m_t >> 1) % 40;
        text_o(176 + (zy >> 2), 110 - zy, "Z", C_WHITE, C_BLACK, 2 + (zy > 20));
        text_o(196, 96 - ((zy + 20) % 40) / 2, "z", C_WHITE, C_BLACK, 1);
    }
    blob(120, 150, 7, 4, C_GREEN);
    // fly
    int fx = sw_fx >> 8, fy = sw_fy >> 8;
    if (sw_splat) {
        splat(fx, fy, 9, C_LIME, 3);
        fill_ellipse(fx, fy, 8, 3, C_DGRAY);
        text(fx - 6, fy - 3, "X X", C_WHITE, 1);
    } else draw_fly(fx, fy, m_t);
    // swatter
    int s = sw_swing > 8 ? 30 + (12 - sw_swing) * 3 : (sw_swing > 4 ? 22 : 30);
    int sx = sw_sx, sy = sw_sy;
    thick_line(sx + 6, sy + s / 2, sx + 26, sy + 56, 8, C_BLACK);
    thick_line(sx + 6, sy + s / 2, sx + 26, sy + 56, 5, C_BROWN);
    rect_o(sx - s / 2, sy - s / 2, s, s, C_RED);
    for (int i = 1; i < 4; i++) {
        fill_rect(sx - s / 2 + i * s / 4, sy - s / 2, 1, s, C_DRED);
        fill_rect(sx - s / 2, sy - s / 2 + i * s / 4, s, 1, C_DRED);
    }
    if (sw_swing >= 4 && sw_swing <= 8) draw_star(sx, sy, 22, C_YELLOW, m_t * 8);
}

// ======================================================================= BLOW!
// Mash A to blow a bubblegum bubble until it pops all over the sheep.
static int bl_p, bl_need, bl_idle, bl_pop, bl_puff;

static void blow_init(void) {
    static const u8 NEED[3] = {9, 13, 17};
    bl_need = NEED[m_diff];
    bl_p = 0; bl_idle = 0; bl_pop = 0; bl_puff = 0;
}

static void blow_update(void) {
    if (bl_puff) bl_puff--;
    if (bl_pop) { bl_pop++; return; }
    if (m_result) return;
    if (HIT(KEY_A)) {
        bl_p++;
        bl_idle = 0;
        bl_puff = 5;
        sfx(SFX_PUMP);
        if (bl_p >= bl_need) { bl_pop = 1; micro_win(); sfx(SFX_POP); }
    } else if (++bl_idle > 26 - m_diff * 4 && bl_p > 0) {
        bl_p--;
        bl_idle = 0;
    }
}

static void sheep(int x, int y, int puff) {
    static const s8 WX[8] = {-26, -14, 0, 14, 26, -20, 0, 20};
    static const s8 WY[8] = {0, -10, -14, -10, 0, 12, 14, 12};
    for (int i = 0; i < 4; i++) thick_line(x - 18 + i * 12, y + 12, x - 18 + i * 12, y + 34, 5, C_BLACK);
    for (int i = 0; i < 8; i++) fill_circle(x + WX[i], y + WY[i], 15, C_BLACK);
    for (int i = 0; i < 8; i++) fill_circle(x + WX[i], y + WY[i], 13, C_WHITE);
    fill_circle(x - 6, y - 6, 6, C_CREAM);
    // head
    int hx = x + 36, hy = y - 10;
    blob(hx - 8, hy - 18, 6, 4, C_DGRAY);
    blob(hx + 14, hy - 16, 6, 4, C_DGRAY);
    blob(hx, hy, 15, 18 + puff / 2, C_DGRAY);
    for (int i = -1; i <= 1; i++) fill_circle(hx + i * 8, hy - 18, 7, C_WHITE);
    googly_w(hx - 6, hy - 6, 6, 21);
    googly_w(hx + 7, hy - 6, 6, 22);
    fill_ellipse(hx - 6 + 0, hy + 8, 4 + puff, 3 + puff / 2, C_PINK);
    fill_ellipse(hx + 6, hy + 8, 4 + puff, 3 + puff / 2, C_PINK);
}

static void blow_draw(void) {
    bg_rays(150, 60, C_SKY, C_CYAN, 14, m_t * 2);
    fill_rect(0, 132, 240, 28, C_BLACK);
    fill_rect(0, 134, 240, 26, C_GREEN);
    for (int i = 0; i < 12; i++) fill_tri(i * 22, 134, i * 22 + 6, 126, i * 22 + 12, 134, C_GREEN);
    sheep(70, 98, bl_puff);
    int mx = 106 + 12, my = 98;
    if (bl_pop == 0) {
        int r = 5 + bl_p * 42 / bl_need;
        int bx = mx + r - 2;
        blob(bx, my, r, r * 9 / 10, C_PINK);
        fill_ellipse(bx - r / 3, my - r / 3, r / 4 + 1, r / 6 + 1, C_LPINK);
        if (bl_p > bl_need / 2) googly(bx + r / 3, my - r / 4, 2 + r / 10, -200, 0);
    } else {
        int t = bl_pop;
        burst(mx + 30, my, 10, t, C_PINK, C_MAGENTA);
        splat(mx - 2, my - 2, 14, C_PINK, 5);
        splat(56, 86, 10, C_PINK, 9);
        splat(80, 112, 8, C_PINK, 2);
        googly(mx - 6, my - 6, 6, isin(t * 30), icos(t * 30));
        if (t < 30) text_o(150, 30, "POP!", C_MAGENTA, C_BLACK, 4);
    }
    // counter dots
    for (int i = 0; i < bl_need; i++) fill_rect(8 + i * 8, 6, 6, 6, i < bl_p ? C_MAGENTA : C_WHITE);
}

// ======================================================================= FEED!
// Drop the sandwich into the hungry sandworm's mouth.
static int fd_ph, fd_spd, fd_drop, fd_x, fd_y, fd_vy, fd_wx, fd_wv, fd_done, fd_cx;

static void feed_init(void) {
    static const u8 SPD[3] = {3, 4, 5};
    fd_ph = rnd(256);
    fd_spd = SPD[m_diff];
    fd_drop = 0; fd_done = 0;
    fd_wx = FX(rrange(60, 180));
    fd_wv = m_diff == 0 ? 0 : (m_diff == 1 ? 160 : 260) * (rnd(2) ? 1 : -1);
    fd_cx = 120;
}

static void feed_update(void) {
    fd_ph += fd_spd;
    if (!fd_drop) fd_cx = 120 + (isin(fd_ph) * 96 >> 8);
    if (!fd_done) {
        fd_wx += fd_wv;
        if (fd_wx < FX(40) || fd_wx > FX(200)) fd_wv = -fd_wv;
    }
    if (fd_drop && !fd_done) {
        fd_vy += 40;
        fd_y += fd_vy;
        int y = fd_y >> 8, wx = fd_wx >> 8;
        if (y >= 104 && y < 116 && iabs(fd_x - wx) < 20) { fd_done = 1; micro_win(); sfx(SFX_CHOMP); }
        else if (y >= 134) { fd_done = 2; fd_y = FX(134); micro_lose(); sfx(SFX_SPLAT); }
    }
    if (!fd_drop && !m_result && HIT(KEY_A)) {
        fd_drop = 1; fd_x = fd_cx; fd_y = FX(38); fd_vy = 0;
        sfx(SFX_FALL);
    }
}

static void sandwich(int x, int y, int scared) {
    rect_o(x - 16, y - 8, 32, 5, C_TAN);
    fill_rect(x - 18, y - 3, 36, 3, C_LIME);
    fill_rect(x - 15, y, 30, 3, C_RED);
    fill_rect(x - 16, y + 3, 32, 3, C_YELLOW);
    rect_o(x - 16, y + 6, 32, 5, C_TAN);
    fill_ellipse(x, y - 9, 16, 4, C_TAN);
    googly(x - 6, y - 9, 4, scared ? 0 : -100, scared ? 200 : 100);
    googly(x + 6, y - 9, 4, scared ? 0 : 100, scared ? 200 : 100);
}

static void feed_draw(void) {
    static const u8 SKY[5] = {C_ORANGE, C_SALMON, C_PEACH, C_LEMON, C_CREAM};
    hbands(0, 120, SKY, 5);
    blob(196, 30, 16, 16, C_YELLOW);
    fill_rect(0, 120, 240, 40, C_DSAND);
    fill_rect(0, 122, 240, 38, C_SAND);
    for (int i = 0; i < 6; i++) fill_ellipse((i * 47 + 13) % 240, 140 + (i % 3) * 6, 8, 2, C_DSAND);
    // cactus
    rect_o(20, 70, 10, 52, C_GREEN);
    rect_o(10, 84, 6, 16, C_GREEN);
    rect_o(16, 96, 6, 4, C_GREEN);
    // crane rail
    fill_rect(0, 10, 240, 6, C_BLACK);
    fill_rect(0, 11, 240, 4, C_GRAY);
    int cx = fd_cx;
    rect_o(cx - 10, 8, 20, 10, C_YELLOW);
    line(cx, 18, cx, 30, C_BLACK);
    thick_line(cx - 10, 36, cx - 4, 28, 3, C_BLACK);
    thick_line(cx + 10, 36, cx + 4, 28, 3, C_BLACK);
    // worm
    int wx = fd_wx >> 8;
    int wob = isin(m_t * 6) * 3 >> 8;
    fill_ellipse(wx, 124, 30, 7, C_BLACK);
    fill_ellipse(wx, 124, 27, 5, C_DBROWN);
    for (int i = 0; i < 3; i++) blob(wx + wob * (2 - i) / 2, 120 - i * 10, 20 - i, 9, (i & 1) ? C_SALMON : C_PINK);
    int hy = 96;
    if (fd_done == 1) {
        blob(wx + wob, hy, 24, 18, C_PINK);
        fill_ellipse(wx + wob - 14, hy + 6, 6, 4, C_SALMON);
        fill_ellipse(wx + wob + 14, hy + 6, 6, 4, C_SALMON);
        thick_line(wx - 8, hy + 4, wx + 8, hy + 4, 3, C_BLACK);
        draw_star(wx - 26, hy - 20, 7, C_RED, m_t * 3);
        draw_star(wx + 28, hy - 26, 6, C_RED, m_t * 3);
        googly(wx - 8 + wob, hy - 10, 6, 0, -200);
        googly(wx + 8 + wob, hy - 10, 6, 0, -200);
    } else {
        int open = 10 + (iabs(isin(m_t * 5)) >> 6);
        blob(wx + wob, hy, 24, 18, C_PINK);
        fill_ellipse(wx + wob, hy - 2, 17, open, C_BLACK);
        fill_ellipse(wx + wob, hy - 2 + open / 2, 10, open / 2, C_DRED);
        for (int i = -2; i <= 2; i++) fill_tri(wx + wob + i * 7 - 3, hy - 2 - open + 1, wx + wob + i * 7 + 3, hy - 2 - open + 1, wx + wob + i * 7, hy - open + 5, C_WHITE);
        googly(wx - 10 + wob, hy - 22, 6, fd_drop ? (((fd_x - wx) * 256) / 40) : 0, -120);
        googly(wx + 10 + wob, hy - 22, 6, fd_drop ? (((fd_x - wx) * 256) / 40) : 0, -120);
    }
    if (!fd_drop) sandwich(cx, 44, 0);
    else if (fd_done == 2) {
        splat(fd_x, 136, 14, C_RED, 4);
        sandwich(fd_x, 130, 1);
    } else if (fd_done == 0) sandwich(fd_x, fd_y >> 8, 1);
}

// ======================================================================= SNEAK!
// Hold RIGHT to sneak to the cookie jar - freeze when the painting looks!
static int sn_x, sn_ph, sn_tm, sn_moving, sn_caught, sn_steps;

static void sneak_init(void) {
    sn_x = FX(24);
    sn_ph = 0;
    sn_tm = rrange(40, 70);
    sn_moving = 0; sn_caught = 0; sn_steps = 0;
}

static void sneak_update(void) {
    if (m_result) return;
    if (--sn_tm <= 0) {
        static const u8 WARN[3] = {32, 27, 23};   // long enough to react even when sped up
        sn_ph = (sn_ph + 1) % 3;
        if (sn_ph == 1) { sn_tm = WARN[m_diff]; sfx(SFX_TICK); }
        else if (sn_ph == 2) { sn_tm = rrange(36, 60); sfx(SFX_DING); }
        else sn_tm = rrange(40, 80) - m_diff * 8;
    }
    sn_moving = HELD(KEY_RIGHT) != 0;
    if (sn_moving) { sn_x += 380; sn_steps++; }
    if (sn_ph == 2 && sn_moving) { sn_caught = 1; micro_lose(); sfx(SFX_HURT); }
    if (sn_x >= FX(192)) { micro_win(); sfx(SFX_CHOMP); }
}

static void sneak_draw(void) {
    if (!bg_cached(1)) {
        bg_pattern(PAT_CHECK, C_LEMON, C_CREAM, 16, 0, 0);
        fill_rect(0, 124, 240, 36, C_BROWN);
        for (int y = 126; y < 160; y += 12)
            for (int x = ((y / 12) & 1) * 20; x < 240; x += 40) fill_rect(x, y, 20, 12, C_BRICK);
        fill_rect(0, 122, 240, 4, C_BLACK);
        // counter + cookie jar
        rect_o(188, 92, 52, 32, C_BROWN);
        blob(214, 74, 16, 18, C_SKY);
        fill_ellipse(214, 56, 12, 4, C_RED);
        for (int i = 0; i < 4; i++) blob(206 + (i & 1) * 14, 70 + (i >> 1) * 10, 5, 5, C_TAN);
        bg_store(1);
    }
    // painting
    int shake = (sn_ph == 1) ? (isin(m_t * 40) >> 7) : 0;
    int px = 120 + shake, py = 48;
    rect_o(px - 36, py - 34, 72, 64, C_GOLD);
    fill_rect(px - 30, py - 28, 60, 52, sn_ph == 2 ? C_DRED : C_SKY);
    blob(px, py + 2, 18, 20, C_SKIN);
    fill_ellipse(px, py - 16, 20, 8, C_GRAY);
    fill_rect(px - 20, py + 18, 40, 6, C_PURPLE);
    if (sn_ph == 0) {
        thick_line(px - 12, py - 2, px - 4, py - 2, 2, C_BLACK);
        thick_line(px + 4, py - 2, px + 12, py - 2, 2, C_BLACK);
        text(px + 22, py - 30 - ((m_t >> 2) & 7), "Z", C_NAVY, 1);
    } else if (sn_ph == 1) {
        googly(px - 8, py - 2, 4, 0, 0);
        fill_rect(px - 13, py - 7, 10, 5, C_SKIN);
        googly(px + 8, py - 2, 4, 0, 0);
        fill_rect(px + 3, py - 7, 10, 5, C_SKIN);
        text_o(px + 30, py - 40, "?", C_YELLOW, C_BLACK, 2);
    } else {
        int look = ((sn_x >> 8) - px) * 256 / 120;
        googly(px - 8, py - 2, 6, look, 120);
        googly(px + 8, py - 2, 6, look, 120);
        text_o(px + 30, py - 40, "!", C_RED, C_BLACK, 3);
    }
    if (sn_ph == 2) frown(px, py + 12, 6);
    else fill_rect(px - 4, py + 10, 8, 2, C_BLACK);
    // sneaker (a little gremlin)
    int x = sn_x >> 8, y = 112;
    int step = sn_moving ? (isin(sn_steps * 20) >> 6) : 0;
    if (sn_caught) {
        fill_ellipse(x, y, 30, 40, C_LEMON);
        fill_ellipse(x, y - 4, 22, 30, C_YELLOW);
    }
    thick_line(x - 5, y + 6, x - 7 + step, y + 14, 4, C_DGREEN);
    thick_line(x + 5, y + 6, x + 7 - step, y + 14, 4, C_DGREEN);
    blob(x, y - 2 - iabs(step) / 2, 12, 11, C_GREEN);
    fill_tri(x - 10, y - 8, x - 22, y - 22, x - 4, y - 12, C_GREEN);
    fill_tri(x + 10, y - 8, x + 22, y - 22, x + 4, y - 12, C_GREEN);
    if (sn_caught) {
        googly(x - 4, y - 6, 4, 0, -256);
        googly(x + 4, y - 6, 4, 0, -256);
        fill_ellipse(x, y + 3, 3, 4, C_BLACK);
    } else {
        googly(x - 4, y - 6, 4, 200, 0);
        googly(x + 4, y - 6, 4, 200, 0);
        fill_rect(x - 2, y + 2, 6, 2, C_BLACK);
    }
    if (m_result > 0) blob(x + 12, y - 12, 6, 6, C_TAN);
    // hint
    if (!m_result && sn_ph == 2 && ((m_t >> 2) & 1)) text_c(120, 127, "FREEZE!!", C_RED, C_BLACK, 2);
}

// ======================================================================= BOSS: ABDUCT!
// Fly the saucer, tractor-beam cows, dodge the farmer's tomatoes.
#define NCOW 4
#define NTOM 4
static int ab_x, ab_vx, ab_beam, ab_stun, ab_inv, ab_hp, ab_got, ab_need, ab_fx, ab_ft, ab_hitflash;
static int cw_x[NCOW], cw_y[NCOW], cw_vx[NCOW], cw_vy[NCOW], cw_st[NCOW], cw_t[NCOW];
static int tm_x[NTOM], tm_y[NTOM], tm_vx[NTOM], tm_vy[NTOM], tm_on[NTOM];
static int ab_time;
#define AB_UFO_Y 40
#define AB_GROUND 128
#define AB_TIME (60 * 45)
#define AB_GRAV 3     // tomatoes are lobbed slowly and keep going up past the saucer if they miss
#define AB_WARN 24    // the farmer winds up (arm raised, "!") this many steps before a throw

static void ab_spawn(int i) {
    int left = rnd(2);
    cw_x[i] = FX(left ? -12 : 252);
    cw_vx[i] = (left ? 1 : -1) * rrange(70, 150);
    cw_y[i] = FX(AB_GROUND);
    cw_vy[i] = 0;
    cw_st[i] = 1;
    cw_t[i] = rnd(100);
}

static void abduct_init(void) {
    static const u8 NEED[3] = {5, 7, 9};
    ab_x = FX(120); ab_vx = 0; ab_beam = 0; ab_stun = 0; ab_inv = 0; ab_hp = 3; ab_got = 0;
    ab_need = NEED[m_diff];
    ab_fx = FX(40); ab_ft = 110; ab_hitflash = 0;
    ab_time = AB_TIME;
    for (int i = 0; i < NCOW; i++) { ab_spawn(i); cw_x[i] = FX(rrange(20, 220)); }
    for (int i = 0; i < NTOM; i++) tm_on[i] = 0;
}

static void abduct_update(void) {
    if (m_result) {
        if (m_result > 0) ab_x += (FX(120) - ab_x) / 16;
        return;
    }
    if (--ab_time <= 0) { micro_lose(); sfx(SFX_BUZZ); return; }
    if (ab_hitflash) ab_hitflash--;
    if (ab_inv) ab_inv--;
    // saucer: still nimble enough with the beam on to dodge while carrying a cow
    if (ab_stun) { ab_stun--; ab_beam = 0; }
    else {
        ab_beam = HELD(KEY_A) != 0;
        int acc = ab_beam ? 60 : 80, mx = ab_beam ? 480 : 640;
        if (HELD(KEY_LEFT)) ab_vx -= acc;
        if (HELD(KEY_RIGHT)) ab_vx += acc;
        ab_vx = clamp(ab_vx, -mx, mx);
    }
    ab_vx = ab_vx * 7 / 8;
    ab_x = clamp(ab_x + ab_vx, FX(16), FX(224));
    int ux = ab_x >> 8;
    // cows
    for (int i = 0; i < NCOW; i++) {
        if (cw_st[i] == 0) { if (rnd(60) == 0) ab_spawn(i); continue; }
        int cx = cw_x[i] >> 8;
        cw_t[i]++;
        if (cw_st[i] == 1) {
            if ((cw_t[i] % 160) < 120) cw_x[i] += cw_vx[i] * (m_diff + 2) / 3;
            if (cw_x[i] < -FX(20) || cw_x[i] > FX(260)) cw_st[i] = 0;
            if (ab_beam && iabs(cx - ux) < 14) { cw_st[i] = 2; sfx(SFX_BOING); }
        } else if (cw_st[i] == 2) {
            if (!ab_beam || iabs(cx - ux) > 24) { cw_st[i] = 3; cw_vy[i] = 0; }
            else {
                cw_y[i] -= 280;
                cw_x[i] += (ab_x - cw_x[i]) / 5;
                if ((cw_y[i] >> 8) <= AB_UFO_Y + 12) { cw_st[i] = 0; ab_got++; sfx(SFX_COIN); }
            }
        } else if (cw_st[i] == 3) {
            cw_vy[i] += 40;
            cw_y[i] += cw_vy[i];
            if (cw_y[i] >= FX(AB_GROUND)) { cw_y[i] = FX(AB_GROUND); cw_st[i] = 1; sfx(SFX_HIT); }
        }
    }
    if (ab_got >= ab_need) { micro_win(); sfx(SFX_DING); return; }
    // farmer
    int fx = ab_fx >> 8;
    if (iabs(fx - ux) > 2) ab_fx += (fx < ux ? 1 : -1) * (60 + m_diff * 30);
    // one tomato in the air at a time, two on level 3
    int flying = 0;
    for (int i = 0; i < NTOM; i++) flying += tm_on[i];
    if (ab_ft > 0) ab_ft--;
    if (ab_ft == 0 && flying < 1 + (m_diff == 2)) {
        static const u8 RATE[3] = {100, 90, 78}, FLIGHT[3] = {52, 48, 42};
        ab_ft = RATE[m_diff] + rnd(30);
        for (int i = 0; i < NTOM; i++) if (!tm_on[i]) {
            // lob it at where the saucer is now, arriving FLIGHT steps later: keep moving and it misses
            int t = FLIGHT[m_diff], aim = ab_x;
            tm_on[i] = 1; tm_x[i] = ab_fx; tm_y[i] = FX(AB_GROUND - 20);
            tm_vy[i] = -((FX(AB_GROUND - 20 - AB_UFO_Y) + AB_GRAV * t * (t + 1) / 2) / t);
            tm_vx[i] = (aim - ab_fx) / t;
            sfx(SFX_SHOOT);
            break;
        }
    }
    for (int i = 0; i < NTOM; i++) if (tm_on[i]) {
        tm_vy[i] += AB_GRAV;
        tm_x[i] += tm_vx[i];
        tm_y[i] += tm_vy[i];
        int tx = tm_x[i] >> 8, ty = tm_y[i] >> 8;
        // only on the way up (a miss sails on past), and never twice in quick succession
        if (!ab_stun && !ab_inv && tm_vy[i] < 0 && iabs(tx - ux) < 20 && iabs(ty - AB_UFO_Y) < 7) {
            tm_on[i] = 0;
            ab_stun = 36;
            ab_inv = 100;
            ab_hitflash = 36;
            ab_hp--;
            sfx(SFX_SPLAT);
            if (ab_hp <= 0) { micro_lose(); sfx(SFX_BOOM); }
        }
        if (ty > 170 || ty < -6 || tx < -16 || tx > 256) tm_on[i] = 0;   // gone off the screen
    }
}

static void cow(int x, int y, int flail, int t) {
    int lf = flail ? (isin(t * 20) >> 6) : (isin(t * 8) >> 7);
    for (int i = 0; i < 4; i++) thick_line(x - 9 + i * 6, y + 2, x - 9 + i * 6 + (i & 1 ? lf : -lf), y + 10, 3, C_BLACK);
    blob(x, y - 2, 13, 8, C_WHITE);
    fill_circle(x - 4, y - 4, 4, C_BLACK);
    fill_circle(x + 6, y, 3, C_BLACK);
    blob(x + 14, y - 8, 6, 6, C_WHITE);
    fill_ellipse(x + 17, y - 4, 4, 3, C_PINK);
    googly(x + 13, y - 10, 3, flail ? 0 : 100, flail ? -256 : 100);
    if (flail && ((t >> 3) & 1)) text(x - 16, y - 22, "MOO", C_WHITE, 1);
}

static void abduct_draw(void) {
    gfx_clear(C_NIGHT);
    for (int i = 0; i < 24; i++) plot((i * 97 + 13) % 240, (i * 53) % 100, ((i + (m_t >> 3)) % 5) ? C_WHITE : C_YELLOW);
    fill_circle(200, 22, 12, C_LEMON);
    fill_circle(196, 19, 3, C_SAND);
    // hills + barn
    fill_ellipse(60, 140, 90, 30, C_DGREEN);
    fill_ellipse(190, 146, 90, 30, C_DGREEN);
    rect_o(196, 100, 34, 30, C_DRED);
    fill_tri(192, 100, 213, 82, 234, 100, C_BRICK);
    fill_rect(206, 112, 14, 18, C_WHITE);
    fill_rect(0, AB_GROUND + 8, 240, 30, C_GREEN);
    fill_rect(0, AB_GROUND + 8, 240, 2, C_BLACK);
    int ux = ab_x >> 8;
    // beam (dithered stripes)
    if (ab_beam) {
        for (int y = AB_UFO_Y + 8; y < AB_GROUND + 10; y += 2) {
            int hw = 6 + (y - AB_UFO_Y) / 4;
            hspan(ux - hw, ux + hw, y, ((y >> 1) + (m_t >> 1)) % 4 ? C_LEMON : C_YELLOW);
        }
    }
    // cows
    for (int i = 0; i < NCOW; i++) if (cw_st[i]) cow(cw_x[i] >> 8, cw_y[i] >> 8, cw_st[i] >= 2, m_t + i * 9);
    // farmer
    int fx = ab_fx >> 8, fy = AB_GROUND;
    thick_line(fx - 4, fy, fx - 5, fy + 8, 4, C_BLUE);
    thick_line(fx + 4, fy, fx + 5, fy + 8, 4, C_BLUE);
    rect_o(fx - 8, fy - 18, 16, 18, C_BLUE);
    blob(fx, fy - 26, 8, 8, C_SKIN);
    fill_rect(fx - 14, fy - 34, 28, 3, C_GOLD);
    fill_rect(fx - 7, fy - 42, 14, 9, C_GOLD);
    googly(fx - 3, fy - 27, 3, (ux - fx) > 0 ? 150 : -150, -150);
    googly(fx + 3, fy - 27, 3, (ux - fx) > 0 ? 150 : -150, -150);
    thick_line(fx - 6, fy - 32, fx - 1, fy - 30, 2, C_BLACK);
    thick_line(fx + 6, fy - 32, fx + 1, fy - 30, 2, C_BLACK);
    int winding = ab_ft > 0 && ab_ft < AB_WARN;
    thick_line(fx + 8, fy - 14, fx + 16, fy - 22 + (winding ? -20 : 0), 3, C_SKIN);
    if (winding) {
        blob(fx + 17, fy - 46, 5, 5, C_RED);
        if ((m_t >> 2) & 1) text_o(fx - 3, fy - 62, "!", C_YELLOW, C_BLACK, 2);
    }
    // tomatoes
    for (int i = 0; i < NTOM; i++) if (tm_on[i]) {
        blob(tm_x[i] >> 8, tm_y[i] >> 8, 5, 5, C_RED);
        fill_rect((tm_x[i] >> 8) - 1, (tm_y[i] >> 8) - 7, 3, 3, C_GREEN);
    }
    // saucer
    int uy = AB_UFO_Y + (isin(m_t * 6) >> 7) + (ab_stun ? (isin(m_t * 40) >> 7) : 0);
    if (!(ab_inv && !ab_stun && ((m_t >> 2) & 1))) {   // blinks while safe after a hit
        blob(ux, uy - 8, 14, 12, C_SKY);
        blob(ux, uy - 8, 9, 8, C_PURPLE);
        if (ab_stun) googly(ux, uy - 10, 5, isin(m_t * 30), icos(m_t * 30));
        else googly_w(ux, uy - 10, 5, 30);
        blob(ux, uy, 28, 7, C_LGRAY);
        fill_ellipse(ux, uy + 3, 22, 3, C_GRAY);
        for (int i = 0; i < 5; i++) fill_circle(ux - 20 + i * 10, uy + 1, 2, C_RB0 + ((i + (m_t >> 3)) & 7));
    }
    if (ab_hitflash) splat(ux + 8, uy - 4, 6, C_RED, 7);
    // HUD
    char b[16], n[8];
    int k = 0;
    const char *p = "COWS ";
    while (*p) b[k++] = *p++;
    for (p = itoa_s(ab_got, n); *p;) b[k++] = *p++;
    b[k++] = '/';
    for (p = itoa_s(ab_need, n); *p;) b[k++] = *p++;
    b[k] = 0;
    text_o(4, 4, b, C_WHITE, C_BLACK, 1);
    for (int i = 0; i < 3; i++) blob(176 + i * 14, 8, 5, 4, i < ab_hp ? C_RED : C_DGRAY);
    int tw = ab_time * 100 / AB_TIME;
    fill_rect(70, 4, 102, 7, C_BLACK);
    fill_rect(71, 5, tw, 5, tw < 25 ? C_RED : C_LIME);
    if (m_result > 0) text_c(120, 64, "ALL ABOARD!", C_YELLOW, C_BLACK, 3);
}

const Micro M_SWAT   = {"SWAT!",  "FLY SWATTER",   HOST_BLORPO, CT_DPAD | CT_A, 8, 0, swat_init, swat_update, swat_draw};
const Micro M_BLOW   = {"BLOW!",  "BUBBLEGUM SHEEP", HOST_BLORPO, CT_A, 8, 0, blow_init, blow_update, blow_draw};
const Micro M_FEED   = {"FEED!",  "SANDWORM SNACK", HOST_BLORPO, CT_A, 8, 0, feed_init, feed_update, feed_draw};
const Micro M_SNEAK  = {"SNEAK!", "COOKIE HEIST",   HOST_BLORPO, CT_LR, 12, 0, sneak_init, sneak_update, sneak_draw};
const Micro M_ABDUCT = {"ABDUCT!", "COW-NAPPER 3000", HOST_BLORPO, CT_LR | CT_A, 0, MF_BOSS, abduct_init, abduct_update, abduct_draw};
