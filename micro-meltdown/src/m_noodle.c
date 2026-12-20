// MADAME NOODLE's channel: food & nature.
#include "game.h"
#define FX(n) ((n) << 8)

// ======================================================================= CATCH!
// Catch every egg in the frying pan.
#define NEGG 5
static int ct_px, ct_n, ct_caught, eg_x[NEGG], eg_y[NEGG], eg_vy[NEGG], eg_st[NEGG], eg_t0[NEGG];
static const u8 HEN_X[5] = {28, 74, 120, 166, 212};

static void catch_init(void) {
    ct_px = FX(120);
    ct_n = 3 + m_diff;
    ct_caught = 0;
    int gap = 150 / ct_n;
    int last = -1;
    int reach = m_diff == 0 ? 4 : m_diff == 1 ? 3 : 2;   // hens the pan can cross between two eggs
    for (int i = 0; i < ct_n; i++) {
        int h;
        do h = rnd(5); while (h == last || (last >= 0 && iabs(h - last) > reach));
        last = h;
        eg_x[i] = HEN_X[h];
        eg_t0[i] = 10 + i * gap;
        eg_st[i] = 0;
        eg_y[i] = FX(38);
        eg_vy[i] = 120;
    }
}

static void catch_update(void) {
    if (!m_result) {
        if (HELD(KEY_LEFT)) ct_px -= 900;
        if (HELD(KEY_RIGHT)) ct_px += 900;
        ct_px = clamp(ct_px, FX(20), FX(220));
    }
    int px = ct_px >> 8;
    for (int i = 0; i < ct_n; i++) {
        if (eg_st[i] == 0 && m_t >= eg_t0[i] + 24) { eg_st[i] = 1; sfx(SFX_POP); }
        if (eg_st[i] == 1) {
            eg_vy[i] += 18;
            eg_y[i] += eg_vy[i];
            int y = eg_y[i] >> 8;
            if (y >= 116 && y < 128 && iabs(eg_x[i] - px) < 24 && !m_result) {
                eg_st[i] = 2; ct_caught++; sfx(SFX_COIN);
                eg_x[i] = eg_x[i] - px;
                if (ct_caught >= ct_n) micro_win();
            } else if (y >= 140) {
                eg_st[i] = 3; eg_y[i] = FX(140);
                sfx(SFX_SPLAT);
                micro_lose();
            }
        }
    }
}

static void hen(int x, int y, int laying, int t) {
    int sh = laying ? (isin(t * 50) >> 7) : 0;
    x += sh;
    blob(x, y, 14, 11, C_WHITE);
    fill_tri(x + 10, y - 2, x + 20, y - 10, x + 16, y + 2, C_WHITE);
    fill_tri(x - 12, y - 14, x - 6, y - 20, x - 2, y - 12, C_RED);
    googly(x - 6, y - 4, 4, 0, laying ? -200 : 100);
    fill_tri(x - 16, y - 2, x - 22, y, x - 16, y + 2, C_ORANGE);
    if (laying) text_o(x + 10, y - 26, "!", C_RED, C_BLACK, 1);
}

static void catch_draw(void) {
    static const u8 SKY[4] = {C_SKY, C_CYAN, C_MINT, C_WHITE};
    hbands(0, 140, SKY, 4);
    blob(120, 160, 140, 24, C_GREEN);
    fill_rect(0, 46, 240, 6, C_BLACK);
    fill_rect(0, 47, 240, 4, C_BROWN);
    for (int h = 0; h < 5; h++) {
        int laying = 0;
        for (int i = 0; i < ct_n; i++) if (eg_st[i] == 0 && eg_x[i] == HEN_X[h] && m_t >= eg_t0[i]) laying = 1;
        hen(HEN_X[h], 36, laying, m_t);
    }
    int px = ct_px >> 8;
    // eggs
    for (int i = 0; i < ct_n; i++) {
        if (eg_st[i] == 1) {
            int x = eg_x[i], y = eg_y[i] >> 8;
            blob(x, y, 6, 8, C_CREAM);
            googly(x - 2, y - 2, 2, 0, -200);
            googly(x + 3, y - 2, 2, 0, -200);
        } else if (eg_st[i] == 3) {
            splat(eg_x[i], 142, 10, C_WHITE, i);
            fill_circle(eg_x[i], 141, 4, C_YELLOW);
        }
    }
    // pan
    thick_line(px + 26, 124, px + 50, 118, 6, C_BLACK);
    thick_line(px + 26, 124, px + 48, 119, 3, C_DBROWN);
    fill_ellipse(px, 126, 28, 8, C_BLACK);
    fill_ellipse(px, 124, 25, 5, C_DGRAY);
    for (int i = 0; i < ct_n; i++) if (eg_st[i] == 2) {
        int x = px + eg_x[i];
        fill_ellipse(x, 123, 9, 3, C_WHITE);
        fill_circle(x, 122, 3, C_YELLOW);
        plot(x - 1, 121, C_WHITE);
    }
    char b[8];
    b[0] = '0' + ct_caught; b[1] = '/'; b[2] = '0' + ct_n; b[3] = 0;
    text_o(200, 140, b, C_WHITE, C_BLACK, 1);
}

// ======================================================================= CHOP!
// Chop the veggies on the conveyor. Do NOT chop the glove.
#define NVEG 8
static int ch_need, ch_got, ch_scroll, ch_spd, ch_knife, ch_stuck, vg_x[NVEG], vg_k[NVEG], vg_st[NVEG], vg_cut[NVEG];

static void chop_init(void) {
    static const u16 SPD[3] = {420, 520, 620};
    ch_need = 3 + m_diff;
    ch_got = 0; ch_scroll = 0; ch_spd = SPD[m_diff]; ch_knife = 0; ch_stuck = 0;
    int x = 250;
    for (int i = 0; i < NVEG; i++) {
        vg_x[i] = x;
        vg_k[i] = (m_diff > 0 && i > 0 && rnd(4) == 0) ? 3 : rnd(3);
        vg_st[i] = 0; vg_cut[i] = 0;
        x += rrange(46, 64);
    }
}

static void chop_update(void) {
    ch_scroll += ch_spd;
    if (ch_knife) ch_knife--;
    if (ch_stuck) ch_stuck--;
    for (int i = 0; i < NVEG; i++) if (vg_cut[i]) vg_cut[i]++;
    if (m_result) return;
    if (HIT(KEY_A) && !ch_knife && !ch_stuck) {
        ch_knife = 10;
        sfx(SFX_WHOOSH);
        int sc = ch_scroll >> 8, hit = 0;
        for (int i = 0; i < NVEG; i++) {
            int x = vg_x[i] - sc;
            if (vg_st[i] == 0 && iabs(x - 120) < 14) {
                vg_st[i] = 1; vg_cut[i] = 1; hit = 1;
                if (vg_k[i] == 3) { micro_lose(); sfx(SFX_HURT); }
                else { ch_got++; sfx(SFX_CHOMP); if (ch_got >= ch_need) micro_win(); }
                break;
            }
        }
        if (!hit) { ch_knife = 0; ch_stuck = 40; sfx(SFX_BOING); }   // whiff: the knife sticks in the board
    }
}

static void veggie(int x, int y, int k, int cut, int t) {
    int sp = cut ? (cut < 12 ? cut : 12) : 0;
    switch (k) {
    case 0: // carrot
        tri_o(x - 18 - sp, y - 5, x - 18 - sp, y + 5, x + 16 + sp, y, C_ORANGE);
        for (int i = 0; i < 3; i++) thick_line(x - 18 - sp, y, x - 26 - sp, y - 6 + i * 6, 2, C_GREEN);
        break;
    case 1: // cucumber
        blob(x - sp / 2, y, 18 + sp / 4, 7, C_GREEN);
        fill_rect(x - 10, y - 3, 3, 2, C_LIME);
        fill_rect(x + 4, y + 1, 3, 2, C_LIME);
        break;
    case 2: // tomato
        blob(x - sp, y, 10, 10, C_RED);
        if (sp) blob(x + sp, y, 10, 10, C_RED);
        fill_tri(x - 4, y - 10, x + 4, y - 10, x, y - 6, C_GREEN);
        break;
    default: // glove!
        blob(x, y - 2, 12, 10, C_YELLOW);
        for (int i = 0; i < 4; i++) blob(x - 9 + i * 6, y - 14, 3, 6, C_YELLOW);
        blob(x + 13, y, 4, 6, C_YELLOW);
        fill_rect(x - 10, y + 6, 20, 4, C_TEAL);
        googly(x - 4, y - 2, 3, 0, -256);
        googly(x + 4, y - 2, 3, 0, -256);
        fill_circle(x, y + 3, 2, C_BLACK);
        return;
    }
    if (cut) {
        fill_rect(x - 1, y - 10, 3, 20, C_CREAM);
        googly(x - 6 - sp, y - 3, 3, isin(t * 30), icos(t * 30));
        googly(x + 6 + sp, y - 3, 3, isin(t * 30 + 50), icos(t * 30));
    } else {
        googly(x - 4, y - 2, 3, 0, -100);
        googly(x + 4, y - 2, 3, 0, -100);
    }
}

static void chop_draw(void) {
    bg_pattern(PAT_CHECK, C_WHITE, C_SKY, 16, 0, 0);
    fill_rect(0, 96, 240, 64, C_BROWN);
    fill_rect(0, 96, 240, 3, C_BLACK);
    // conveyor
    int sc = ch_scroll >> 8;
    fill_rect(0, 104, 240, 28, C_BLACK);
    fill_rect(0, 106, 240, 24, C_DGRAY);
    for (int i = 0; i < 13; i++) fill_rect(((i * 20 - sc) % 260 + 260) % 260 - 20, 106, 4, 24, C_GRAY);
    for (int i = 0; i < 8; i++) blob(((i * 34 - sc) % 272 + 272) % 272 - 16, 136, 6, 6, C_LGRAY);
    // cutting zone
    fill_rect(104, 102, 32, 2, C_RED);
    // veggies
    for (int i = 0; i < NVEG; i++) {
        int x = vg_x[i] - sc;
        if (x < -40 || x > 280) continue;
        veggie(x, 112, vg_k[i], vg_cut[i], m_t + i * 13);
    }
    // knife
    int ky = ch_knife > 5 ? 62 + (10 - ch_knife) * 8 : (ch_knife > 0 ? 62 + ch_knife * 8 : 46);
    if (ch_knife == 0) ky = 46 + (isin(m_t * 6) >> 7);
    if (ch_stuck) ky = 102 + (ch_stuck > 30 ? (isin(m_t * 70) >> 6) : 0);   // stuck in the board, wobbling
    rect_o(106, ky - 34, 28, 34, C_LGRAY);
    fill_rect(106, ky - 6, 28, 6, C_WHITE);
    rect_o(114, ky - 52, 12, 18, C_BROWN);
    fill_circle(128, ky - 26, 3, C_BLACK);
    char b[16], n[8];
    int k = 0;
    const char *p = itoa_s(ch_need - ch_got > 0 ? ch_need - ch_got : 0, n);
    while (*p) b[k++] = *p++;
    p = " MORE!";
    while (*p) b[k++] = *p++;
    b[k] = 0;
    if (!m_result) text_o(8, 8, b, C_WHITE, C_BLACK, 2);
    if (ch_stuck && !m_result) text_c(170, 40, "STUCK!", C_RED, C_BLACK, 2);
    if (m_result < 0) text_c(120, 8, "OUCH!!", C_RED, C_BLACK, 3);
}

// ======================================================================= FISH!
// Wait... wait... press A the instant the bobber dips.
static int fi_bite, fi_win, fi_nib[3], fi_nn, fi_state, fi_catch;

static void fish_init(void) {
    static const u8 WIN[3] = {26, 20, 15};
    fi_bite = rrange(80, 170);
    fi_win = WIN[m_diff];
    fi_nn = rnd(3) + m_diff;
    if (fi_nn > 3) fi_nn = 3;
    for (int i = 0; i < fi_nn; i++) fi_nib[i] = rrange(40, fi_bite - 14);
    fi_state = 0;
    fi_catch = rnd(3);
}

static void fish_update(void) {
    if (m_result) { fi_state++; return; }
    if (m_t == fi_bite) sfx(SFX_DING);
    for (int i = 0; i < fi_nn; i++) if (m_t == fi_nib[i]) sfx(SFX_TICK);
    if (HIT(KEY_A)) {
        if (m_t >= fi_bite && m_t < fi_bite + fi_win) { micro_win(); sfx(SFX_JUMP); }
        else { micro_lose(); sfx(SFX_BUZZ); }
        fi_state = 1;
    } else if (m_t >= fi_bite + fi_win) { micro_lose(); sfx(SFX_BUZZ); fi_state = 1; }
}

static void fish_draw(void) {
    static const u8 SKY[5] = {C_NAVY, C_DPURPLE, C_PURPLE, C_PINK, C_SALMON};
    hbands(0, 80, SKY, 5);
    fill_circle(180, 78, 22, C_ORANGE);
    fill_rect(0, 80, 240, 80, C_DSEA);
    for (int i = 0; i < 10; i++) fill_rect(((i * 30 + m_t / 2) % 270) - 20, 90 + (i % 4) * 16, 16, 2, C_SEA);
    // pier
    fill_rect(0, 70, 50, 10, C_BROWN);
    fill_rect(6, 80, 6, 50, C_DBROWN);
    fill_rect(36, 80, 6, 50, C_DBROWN);
    // rod + line
    int bx = 150, by = 92;
    int dip = 0;
    for (int i = 0; i < fi_nn; i++) if (m_t >= fi_nib[i] && m_t < fi_nib[i] + 6) dip = 3;
    int biting = m_t >= fi_bite && m_t < fi_bite + fi_win && !m_result;
    if (biting) dip = 8 + (isin(m_t * 40) >> 7);
    int bend = biting ? 10 : 0;
    thick_line(30, 66, 96, 22 + bend, 3, C_BROWN);
    if (m_result > 0) {
        int t = m_t - m_rest;
        int fx = 96 + t, fy = 60 - t * 2 + t * t / 10;
        line(96, 22 + bend, fx, fy - 10, C_WHITE);
        if (fi_catch == 0) {
            blob(fx, fy, 16, 9, C_ORANGE);
            fill_tri(fx + 14, fy, fx + 26, fy - 9, fx + 26, fy + 9, C_ORANGE);
            googly(fx - 8, fy - 2, 4, -100, 0);
            fill_rect(fx - 13, fy - 7, 12, 3, C_BLACK);
        } else if (fi_catch == 1) {
            rect_o(fx - 6, fy - 16, 12, 22, C_BROWN);
            rect_o(fx - 6, fy + 2, 22, 10, C_BROWN);
            googly(fx, fy - 8, 3, 0, 0);
        } else {
            blob(fx, fy, 10, 8, C_YELLOW);
            blob(fx - 8, fy - 10, 6, 6, C_YELLOW);
            fill_tri(fx - 14, fy - 10, fx - 20, fy - 8, fx - 14, fy - 6, C_ORANGE);
            googly(fx - 8, fy - 12, 2, 0, 0);
        }
        if (t < 40) text_c(120, 20, "GOTCHA!", C_YELLOW, C_BLACK, 3);
    } else {
        line(96, 22 + bend, bx, by + dip - 4, C_WHITE);
        int bob = isin(m_t * 5) >> 7;
        blob(bx, by + dip + bob, 6, 6, C_WHITE);
        fill_rect(bx - 6, by + dip + bob, 13, 4, C_RED);
        if (biting) text_o(bx - 6, by - 36, "!", C_RED, C_BLACK, 4);
        // fish shadow
        int sx = bx + (icos(m_t * 3) * 30 >> 8), sy = 124 + (isin(m_t * 3) * 10 >> 8);
        if (m_t > fi_bite - 30) { sx = bx; sy = by + 20; }
        fill_ellipse(sx, sy, 12, 4, C_NAVY);
        if (m_result < 0) text_c(120, 20, m_rest < fi_bite ? "TOO SOON!" : "IT GOT AWAY!", C_WHITE, C_BLACK, 2);
    }
}

// ======================================================================= BLOOM!
// Move the watering can and hold A to water every sprout until it blooms.
#define NSPR 5
static int bm_x, bm_n, bm_need, bm_w[NSPR], bm_done, bm_pour;

static void bloom_init(void) {
    static const u8 NEED[3] = {28, 24, 20};
    bm_n = 3 + m_diff;
    bm_need = NEED[m_diff];
    bm_x = FX(120);
    for (int i = 0; i < bm_n; i++) bm_w[i] = 0;
    bm_done = 0; bm_pour = 0;
}

static int spr_x(int i) { return 120 - (bm_n - 1) * 22 + i * 44; }

static void bloom_update(void) {
    if (m_result) return;
    if (HELD(KEY_LEFT)) bm_x -= 700;
    if (HELD(KEY_RIGHT)) bm_x += 700;
    bm_x = clamp(bm_x, FX(16), FX(224));
    bm_pour = HELD(KEY_A) != 0;
    if (bm_pour) {
        int sx = (bm_x >> 8) - 18;
        for (int i = 0; i < bm_n; i++) {
            if (iabs(spr_x(i) - sx) < 12 && bm_w[i] < bm_need) {
                bm_w[i]++;
                if (bm_w[i] == bm_need) { bm_done++; sfx(SFX_POP); if (bm_done == bm_n) { micro_win(); sfx(SFX_DING); } }
            }
        }
        if ((m_t & 7) == 0) sfx(SFX_WHOOSH);
    }
}

static void bloom_draw(void) {
    static const u8 SKY[3] = {C_SKY, C_CYAN, C_MINT};
    hbands(0, 112, SKY, 3);
    blob(36, 28, 16, 16, C_YELLOW);
    googly_w(31, 26, 4, 50);
    googly_w(41, 26, 4, 51);
    grin(36, 33, 6, 4, 0);
    fill_rect(0, 112, 240, 48, C_DBROWN);
    fill_rect(0, 112, 240, 8, C_BROWN);
    for (int i = 0; i < bm_n; i++) {
        int x = spr_x(i), g = bm_w[i] * 256 / bm_need;
        int top = 112 - 8 - g * 40 / 256;
        thick_line(x, 114, x, top, 3, C_DGREEN);
        blob(x - 6, top + 10 + (g >> 6), 5, 3, C_GREEN);
        if (bm_w[i] >= bm_need) {
            static const u8 PET[5] = {C_PINK, C_ORANGE, C_MAGENTA, C_LPURPLE, C_RED};
            for (int k = 0; k < 6; k++) {
                int a = k * 43 + m_t;
                blob(x + (icos(a) * 12 >> 8), top + (isin(a) * 12 >> 8), 6, 6, PET[i % 5]);
            }
            blob(x, top, 7, 7, C_YELLOW);
            googly(x - 3, top - 1, 3, 0, 0);
            googly(x + 3, top - 1, 3, 0, 0);
        } else {
            blob(x, top, 3 + g / 64, 3 + g / 64, C_LIME);
            fill_rect(x - 10, 128, 20, 4, C_BLACK);
            fill_rect(x - 9, 129, g * 18 / 256, 2, C_SKY);
        }
    }
    // watering can
    int cx = bm_x >> 8, cy = 46 + (bm_pour ? 4 : 0);
    if (bm_pour) {
        for (int i = 0; i < 6; i++) {
            int dy = (m_t * 4 + i * 11) % 60;
            fill_rect(cx - 20 + (i % 3) * 3, cy + 6 + dy, 2, 4, C_BLUE);
        }
    }
    thick_line(cx - 6, cy, cx - 20, cy - 2 + (bm_pour ? 6 : 0), 4, C_BLACK);
    blob(cx - 21, cy - 2 + (bm_pour ? 6 : 0), 3, 3, C_BLUE);
    rect_o(cx - 8, cy - 12, 22, 20, C_BLUE);
    thick_line(cx + 14, cy - 8, cx + 18, cy + 4, 3, C_BLACK);
    googly(cx, cy - 4, 4, -200, 100);
    googly(cx + 8, cy - 4, 4, -200, 100);
}

// ======================================================================= BOSS: ESCAPE!
// Meatball maze! Grab 3 parmesan wedges, then roll into the bowl. Avoid the fork.
#define MZ_W 15
#define MZ_H 9
static const char *const MAZES[3][MZ_H] = {
    {"###############",
     "#P....#.....C.#",
     "#.###.#.###.#.#",
     "#.#C......#...#",
     "#.#.##.##.#.###",
     "#.....#F......#",
     "###.#.#.####.##",
     "#C..#.......#B#",
     "###############"},
    {"###############",
     "#P..#....#...C#",
     "#.#.#.##.#.##.#",
     "#.#...#C...#..#",
     "#.###.#.####.##",
     "#...#...F.....#",
     "##.#.###.###.##",
     "#C.#.....#...B#",
     "###############"},
    {"###############",
     "#P......#....C#",
     "#.####.##.###.#",
     "#....#....#...#",
     "##.#.#.##.#.#.#",
     "#C.#...F#...#.#",
     "#.####.##.###.#",
     "#......#.....B#",
     "###############"},
};

static u8 mz[MZ_H][MZ_W];
static int mz_px, mz_py, mz_pd, mz_pp, mz_want, mz_fx, mz_fy, mz_fd, mz_fp, mz_fspd, mz_cheese, mz_lives, mz_hit, mz_win;
static int mz_sx, mz_sy, mz_ffx, mz_ffy;
static const s8 DX[4] = {1, 0, -1, 0}, DY[4] = {0, 1, 0, -1};

static void maze_init(void) {
    int m = rnd(3);
    mz_cheese = 0;
    for (int y = 0; y < MZ_H; y++)
        for (int x = 0; x < MZ_W; x++) {
            char c = MAZES[m][y][x];
            mz[y][x] = c == '#' ? 1 : (c == 'C' ? 2 : (c == 'B' ? 3 : 0));
            if (c == 'P') { mz_sx = x; mz_sy = y; }
            if (c == 'F') { mz_ffx = x; mz_ffy = y; }
        }
    mz_px = mz_sx; mz_py = mz_sy; mz_pd = -1; mz_pp = 0; mz_want = -1;
    mz_fx = mz_ffx; mz_fy = mz_ffy; mz_fd = -1; mz_fp = 0;
    static const u16 FS[3] = {300, 360, 430};
    mz_fspd = FS[m_diff];
    mz_lives = 3; mz_hit = 0; mz_win = 0;
}

static int open_cell(int x, int y) { return x >= 0 && y >= 0 && x < MZ_W && y < MZ_H && mz[y][x] != 1; }

static int fork_dir(void) {
    // BFS from player to find the next step for the fork
    static u8 dist[MZ_H][MZ_W];
    static u8 qx[MZ_W * MZ_H], qy[MZ_W * MZ_H];
    for (int y = 0; y < MZ_H; y++) for (int x = 0; x < MZ_W; x++) dist[y][x] = 255;
    int h = 0, t = 0;
    dist[mz_py][mz_px] = 0; qx[t] = mz_px; qy[t] = mz_py; t++;
    while (h < t) {
        int x = qx[h], y = qy[h]; h++;
        for (int d = 0; d < 4; d++) {
            int nx = x + DX[d], ny = y + DY[d];
            if (open_cell(nx, ny) && dist[ny][nx] == 255) { dist[ny][nx] = dist[y][x] + 1; qx[t] = nx; qy[t] = ny; t++; }
        }
    }
    int best = -1, bd = 255;
    for (int d = 0; d < 4; d++) {
        int nx = mz_fx + DX[d], ny = mz_fy + DY[d];
        if (open_cell(nx, ny) && dist[ny][nx] < bd) { bd = dist[ny][nx]; best = d; }
    }
    if (rnd(8) == 0) { int d = rnd(4); if (open_cell(mz_fx + DX[d], mz_fy + DY[d])) best = d; }
    return best;
}

static void maze_update(void) {
    if (mz_hit) { if (--mz_hit == 0) { mz_px = mz_sx; mz_py = mz_sy; mz_pd = -1; mz_pp = 0; mz_fx = mz_ffx; mz_fy = mz_ffy; mz_fd = -1; mz_fp = 0; } return; }
    if (m_result) { mz_win++; return; }
    if (HELD(KEY_RIGHT)) mz_want = 0;
    else if (HELD(KEY_DOWN)) mz_want = 1;
    else if (HELD(KEY_LEFT)) mz_want = 2;
    else if (HELD(KEY_UP)) mz_want = 3;
    // player movement (cell to cell)
    if (mz_pd < 0) {
        if (mz_want >= 0 && open_cell(mz_px + DX[mz_want], mz_py + DY[mz_want])) {
            if (!(mz[mz_py + DY[mz_want]][mz_px + DX[mz_want]] == 3 && mz_cheese < 3)) { mz_pd = mz_want; mz_pp = 0; }
        }
    } else if (mz_pd >= 0 && mz_want == ((mz_pd + 2) & 3)) {
        mz_px += DX[mz_pd]; mz_py += DY[mz_pd];
        mz_pd = mz_want; mz_pp = 4096 - mz_pp;
    }
    if (mz_pd >= 0) {
        mz_pp += 512;
        if (mz_pp >= 4096) {
            mz_px += DX[mz_pd]; mz_py += DY[mz_pd];
            mz_pp = 0; mz_pd = -1;
            if (mz[mz_py][mz_px] == 2) { mz[mz_py][mz_px] = 0; mz_cheese++; sfx(SFX_COIN); if (mz_cheese == 3) sfx(SFX_DING); }
            if (mz[mz_py][mz_px] == 3) { micro_win(); sfx(SFX_CHOMP); return; }
            if (mz_want >= 0 && open_cell(mz_px + DX[mz_want], mz_py + DY[mz_want]) &&
                !(mz[mz_py + DY[mz_want]][mz_px + DX[mz_want]] == 3 && mz_cheese < 3)) { mz_pd = mz_want; }
            if (!HELD(KEY_DPAD)) mz_want = -1;
        }
    }
    // fork
    if (m_t > 60) {
        if (mz_fd < 0) { mz_fd = fork_dir(); mz_fp = 0; }
        if (mz_fd >= 0) {
            mz_fp += mz_fspd;
            if (mz_fp >= 4096) { mz_fx += DX[mz_fd]; mz_fy += DY[mz_fd]; mz_fd = -1; mz_fp = 0; }
        }
    }
    // collision (pixel distance)
    int ppx = mz_px * 16 + (mz_pd >= 0 ? DX[mz_pd] * (mz_pp >> 8) : 0);
    int ppy = mz_py * 16 + (mz_pd >= 0 ? DY[mz_pd] * (mz_pp >> 8) : 0);
    int fpx = mz_fx * 16 + (mz_fd >= 0 ? DX[mz_fd] * (mz_fp >> 8) : 0);
    int fpy = mz_fy * 16 + (mz_fd >= 0 ? DY[mz_fd] * (mz_fp >> 8) : 0);
    if (iabs(ppx - fpx) < 11 && iabs(ppy - fpy) < 11) {
        mz_lives--;
        sfx(SFX_HURT);
        if (mz_lives <= 0) micro_lose();
        else mz_hit = 50;
    }
}

static void maze_draw(void) {
    if (!bg_cached(1)) {   // the walls never change, so draw them once
        bg_pattern(PAT_CHECK, C_RED, C_WHITE, 8, 0, 0);
        for (int y = 0; y < MZ_H; y++)
            for (int x = 0; x < MZ_W; x++) {
                if (mz[y][x] != 1) continue;
                int px = x * 16, py = y * 16;
                fill_rect(px, py, 16, 16, C_TOAST3);
                fill_rect(px + 1, py + 1, 14, 13, C_TOAST2);
                for (int k = 0; k < 4; k++) fill_rect(px + k * 4, py + ((k & 1) ? 1 : 2), 3, 2, C_LEMON);
            }
        fill_rect(0, 144, 240, 16, C_BLACK);
        text(4, 148, "PARMESAN:", C_YELLOW, 1);
        bg_store(1);
    }
    for (int y = 0; y < MZ_H; y++)
        for (int x = 0; x < MZ_W; x++) {
            int px = x * 16, py = y * 16;
            if (mz[y][x] == 2) {
                fill_tri(px + 2, py + 13, px + 14, py + 13, px + 14, py + 3, C_BLACK);
                fill_tri(px + 4, py + 12, px + 13, py + 12, px + 13, py + 5, C_YELLOW);
                fill_rect(px + 10, py + 9, 2, 2, C_GOLD);
            } else if (mz[y][x] == 3) {
                half_ellipse(px + 8, py + 6, 8, 8, C_BLACK);
                half_ellipse(px + 8, py + 6, 6, 6, C_RED);
                if (mz_cheese < 3) fill_rect(px + 1, py + 2, 14, 4, C_DGRAY);
                else fill_ellipse(px + 8, py + 6, 6, 2, C_LEMON);
            }
        }
    int ppx = mz_px * 16 + (mz_pd >= 0 ? DX[mz_pd] * (mz_pp >> 8) : 0) + 8;
    int ppy = mz_py * 16 + (mz_pd >= 0 ? DY[mz_pd] * (mz_pp >> 8) : 0) + 8;
    int fpx = mz_fx * 16 + (mz_fd >= 0 ? DX[mz_fd] * (mz_fp >> 8) : 0) + 8;
    int fpy = mz_fy * 16 + (mz_fd >= 0 ? DY[mz_fd] * (mz_fp >> 8) : 0) + 8;
    // meatball
    if (!(mz_hit && ((m_t >> 2) & 1))) {
        blob(ppx, ppy, 6, 6, C_BROWN);
        fill_rect(ppx - 3, ppy - 4, 2, 2, C_TAN);
        googly(ppx - 2, ppy - 1, 2, DX[mz_pd < 0 ? 0 : mz_pd] * 200, DY[mz_pd < 0 ? 0 : mz_pd] * 200);
        googly(ppx + 3, ppy - 1, 2, DX[mz_pd < 0 ? 0 : mz_pd] * 200, DY[mz_pd < 0 ? 0 : mz_pd] * 200);
    }
    // fork
    rect_o(fpx - 1, fpy - 2, 3, 10, C_LGRAY);
    for (int k = -1; k <= 1; k++) fill_rect(fpx + k * 3 - 1, fpy - 9, 2, 7, C_LGRAY);
    fill_rect(fpx - 4, fpy - 3, 9, 2, C_LGRAY);
    googly(fpx - 3, fpy + 2, 2, (ppx - fpx) * 20, (ppy - fpy) * 20);
    googly(fpx + 3, fpy + 2, 2, (ppx - fpx) * 20, (ppy - fpy) * 20);
    // HUD
    for (int i = 0; i < 3; i++) fill_tri(64 + i * 12, 155, 73 + i * 12, 155, 73 + i * 12, 147, i < mz_cheese ? C_YELLOW : C_DGRAY);
    text(110, 148, mz_cheese < 3 ? "THEN THE BOWL!" : "TO THE BOWL!!", mz_cheese < 3 ? C_WHITE : C_LIME, 1);
    for (int i = 0; i < 3; i++) blob(206 + i * 12, 152, 4, 4, i < mz_lives ? C_BROWN : C_DGRAY);
    if (m_result > 0) text_c(120, 60, "BUON APPETITO!", C_YELLOW, C_BLACK, 2);
}

const Micro M_CATCH = {"CATCH!", "EGG RAIN",        HOST_NOODLE, CT_LR, 8, 0, catch_init, catch_update, catch_draw};
const Micro M_CHOP  = {"CHOP!",  "VEGGIE CONVEYOR", HOST_NOODLE, CT_A, 8, 0, chop_init, chop_update, chop_draw};
const Micro M_FISH  = {"FISH!",  "PATIENT ANGLER",  HOST_NOODLE, CT_A, 8, 0, fish_init, fish_update, fish_draw};
const Micro M_BLOOM = {"BLOOM!", "SPROUT SHOWER",   HOST_NOODLE, CT_LR | CT_A | CT_HOLD, 8, 0, bloom_init, bloom_update, bloom_draw};
const Micro M_MAZE  = {"ESCAPE!", "MEATBALL MAZE",  HOST_NOODLE, CT_DPAD, 0, MF_BOSS, maze_init, maze_update, maze_draw};
