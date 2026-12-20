// DJ SOCKS' channel: rhythm & timing.
#include "game.h"
#define FX(n) ((n) << 8)

static const char ARROW_CH[5] = {'{', '|', '}', '~', 'A'};   // up, down, left, right, A
static const u16 ARROW_KEY[5] = {KEY_UP, KEY_DOWN, KEY_LEFT, KEY_RIGHT, KEY_A};
static const u8 ARROW_COL[5] = {C_LIME, C_CYAN, C_PINK, C_ORANGE, C_RED};

static void arrow_icon(int x, int y, int k, int r) {
    blob(x, y, r, r, ARROW_COL[k]);
    char s[2] = {ARROW_CH[k], 0};
    int sc = r >= 12 ? 2 : 1;
    text_c(x, y - 3 * sc - (sc - 1), s, C_WHITE, C_BLACK, sc);
}

// ======================================================================= CROAK!
// Three frogs croak in rhythm - you're the fourth frog. Croak on the beat!
static int cr_t0, cr_iv, cr_win, cr_press, cr_cro[4];

static void croak_init(void) {
    static const u8 WIN[3] = {8, 7, 6};
    cr_win = WIN[m_diff];
    cr_iv = (m_diff == 0 || rnd(2)) ? 30 : 15;
    cr_t0 = (cr_iv == 15 && rnd(2)) ? 90 : 60;
    cr_press = -1;
    for (int i = 0; i < 4; i++) cr_cro[i] = -100;
}

static void croak_update(void) {
    for (int i = 0; i < 3; i++) if (m_t == cr_t0 + i * cr_iv) { cr_cro[i] = m_t; sfx(SFX_CROAK); }
    if (m_result) return;
    int target = cr_t0 + 3 * cr_iv;
    if (HIT(KEY_A)) {
        cr_cro[3] = m_t; cr_press = m_t;
        sfx(SFX_CROAK);
        if (iabs(m_t - target) <= cr_win) micro_win();
        else micro_lose();
    } else if (m_t > target + cr_win) micro_lose();
}

static void frog(int x, int y, int col, int cro, int happy, int t) {
    int sac = cro >= 0 && cro < 10 ? 10 - cro : 0;
    int hop = happy ? -(iabs(isin(t * 10)) >> 5) : 0;
    y += hop;
    blob(x, y, 18, 12, col);
    blob(x - 16, y + 8, 7, 4, col);
    blob(x + 16, y + 8, 7, 4, col);
    googly(x - 8, y - 12, 6, 0, happy ? -100 : 150);
    googly(x + 8, y - 12, 6, 0, happy ? -100 : 150);
    if (sac) blob(x, y + 6, 6 + sac, 3 + sac / 2, C_LEMON);
    else thick_line(x - 8, y + 2, x + 8, y + 2, 2, C_BLACK);
    if (sac > 4) text_o(x - 14, y - 34, "CROAK", C_WHITE, C_BLACK, 1);
}

static void croak_draw(void) {
    static const u8 SKY[4] = {C_NIGHT, C_NAVY, C_DPURPLE, C_PURPLE};
    hbands(0, 60, SKY, 4);
    fill_circle(200, 24, 12, C_LEMON);
    for (int i = 0; i < 12; i++) plot((i * 71) % 240, (i * 37) % 50, C_WHITE);
    fill_rect(0, 60, 240, 100, C_DTEAL);
    for (int i = 0; i < 8; i++) fill_rect(((i * 37 + m_t / 3) % 260) - 10, 70 + (i * 11) % 80, 18, 2, C_TEAL);
    static const u8 COLS[3] = {C_GREEN, C_LIME, C_OLIVE};
    for (int i = 0; i < 4; i++) {
        int x = 36 + i * 56, y = 112 - (i & 1) * 8;
        fill_ellipse(x, y + 12, 26, 8, C_BLACK);
        fill_ellipse(x, y + 12, 24, 6, C_GREEN);
        fill_tri(x, y + 12, x + 20, y + 6, x + 22, y + 14, C_DTEAL);
        int c = i < 3 ? COLS[i] : C_PINK;
        frog(x, y, c, m_t - cr_cro[i], m_result > 0, m_t + i * 7);
        if (i == 3) {
            fill_tri(x - 6, y - 22, x + 6, y - 22, x, y - 16, C_RED);
            text_c(x, y + 22, "YOU", C_WHITE, C_BLACK, 1);
        }
    }
    if (m_result > 0) for (int i = 0; i < 4; i++) draw_star(30 + i * 60, 40 + (i & 1) * 10, 6, C_PINK, m_t * 4);
    if (m_result < 0 && cr_press >= 0) text_c(120, 24, cr_press < cr_t0 + 3 * cr_iv ? "TOO EARLY!" : "TOO LATE!", C_WHITE, C_BLACK, 2);
    if (m_result < 0 && cr_press < 0) text_c(120, 24, "TOO LATE!", C_WHITE, C_BLACK, 2);
}

// ======================================================================= COPY!
// Watch the dance moves, then copy them.
static int cp_len, cp_seq[6], cp_idx, cp_pose, cp_pt, cp_start;
#define CP_DUR 24

static void copy_init(void) {
    cp_len = 3 + m_diff;
    for (int i = 0; i < cp_len; i++) cp_seq[i] = rnd(5);
    cp_idx = 0; cp_pose = -1; cp_pt = 0;
    cp_start = 50 + cp_len * CP_DUR + 6;
}

static void copy_update(void) {
    if (cp_pt) cp_pt--;
    if (m_t < cp_start) {
        int i = (m_t - 50) / CP_DUR;
        if (m_t >= 50 && (m_t - 50) % CP_DUR == 0 && i < cp_len) sfx(SFX_BLIP);
        return;
    }
    if (m_t == cp_start) sfx(SFX_DING);
    if (m_result) return;
    for (int k = 0; k < 5; k++) if (HIT(ARROW_KEY[k])) {
        cp_pose = k; cp_pt = 14;
        if (k == cp_seq[cp_idx]) {
            cp_idx++;
            sfx(SFX_CLAP);
            if (cp_idx >= cp_len) { micro_win(); sfx(SFX_COIN); }
        } else { micro_lose(); sfx(SFX_SCRATCH); }
        break;
    }
}

static void sock(int x, int y, int pose, int c1, int c2, int t) {
    int lean = 0, sq = 0, jump = 0;
    if (pose == 0) jump = 12;
    if (pose == 1) sq = 10;
    if (pose == 2) lean = -12;
    if (pose == 3) lean = 12;
    if (pose < 0) jump = (t % 30) < 6 ? 3 : 0;
    y -= jump;
    int ry = 30 - sq, rx = 16 + sq / 2;
    fill_ellipse(x, y + 32, 20, 4, C_BLACK);
    // leaning striped body: x offset slides linearly from 0 at the bottom to lean at the top
    int step = lean * (int)RECIP[2 * ry] ;   // 16.16 offset change per row, upward
    for (int dy = -ry - 2; dy <= ry + 2; dy++) {
        int off = ((ry - dy) * step) >> 16;
        int hw = ell_hw(rx + 2, ry + 2, dy);
        hspan(x + off - hw, x + off + hw, y + dy, C_BLACK);
    }
    int band = 0, bc = 0;
    for (int dy = -ry; dy <= ry; dy++) {
        int off = ((ry - dy) * step) >> 16;
        int hw = ell_hw(rx, ry, dy);
        hspan(x + off - hw, x + off + hw, y + dy, bc ? c1 : c2);
        if (++band == 6) { band = 0; bc ^= 1; }
    }
    int hx = x + lean / 2 + (lean * 1) / 4, hy = y - ry + 14;
    if (pose == 4) { googly(hx - 6, hy, 5, isin(t * 40), icos(t * 40)); googly(hx + 6, hy, 5, isin(t * 40 + 60), icos(t * 40)); draw_star(x + 22, y - 30, 6, C_YELLOW, t * 8); draw_star(x - 22, y - 20, 5, C_YELLOW, t * 8); }
    else { googly(hx - 6, hy, 5, lean * 18, pose == 1 ? 200 : -50); googly(hx + 6, hy, 5, lean * 18, pose == 1 ? 200 : -50); }
    fill_ellipse(hx, hy + 12, 10, pose >= 0 ? 5 : 2, C_BLACK);
    fill_ellipse(hx, hy + 12, 8, pose >= 0 ? 3 : 1, C_DRED);
    if (pose == 0) {
        thick_line(x - 16, y - 4, x - 26, y - 24, 4, C_BLACK);
        thick_line(x + 16, y - 4, x + 26, y - 24, 4, C_BLACK);
    }
}

static void copy_draw(void) {
    gfx_clear(C_NIGHT);
    for (int y = 0; y < 3; y++)
        for (int x = 0; x < 8; x++) {
            int c = C_RB0 + ((x + y * 3 + (m_t / 15)) & 7);
            int ty = 112 + y * 16, tw = 30 + y * 2;
            fill_rect(x * 30 + (120 - 4 * 30) - y, ty, tw - 1, 15, ((x + y) & 1) ? c : C_NAVY);
        }
    // mirror ball
    thick_line(120, 0, 120, 8, 1, C_GRAY);
    blob(120, 16, 9, 9, C_LGRAY);
    for (int i = 0; i < 4; i++) fill_rect(114 + i * 3, 10 + ((i + m_t / 6) % 3) * 4, 2, 2, C_WHITE);
    int demo = -1;
    if (m_t >= 50 && m_t < cp_start) {
        int i = (m_t - 50) / CP_DUR;
        if (i < cp_len && (m_t - 50) % CP_DUR < CP_DUR - 4) demo = cp_seq[i];
    }
    sock(70, 82, demo, C_BLUE, C_WHITE, m_t);
    sock(170, 82, cp_pt ? cp_pose : -1, C_RED, C_WHITE, m_t);
    text_c(70, 124, "DJ SOCKS", C_CYAN, C_BLACK, 1);
    text_c(170, 124, "YOU", C_PINK, C_BLACK, 1);
    if (demo >= 0) arrow_icon(70, 30, demo, 14);
    if (m_t >= cp_start && !m_result) {
        text_c(170, 20, "YOUR TURN!", C_YELLOW, C_BLACK, 1);
        for (int i = 0; i < cp_len; i++) fill_circle(170 - (cp_len - 1) * 6 + i * 12, 36, 4, i < cp_idx ? C_LIME : C_DGRAY);
    }
    if (m_result < 0) {
        text_c(120, 20, "NOPE! IT WAS:", C_WHITE, C_BLACK, 1);
        for (int i = 0; i < cp_len; i++) arrow_icon(120 - (cp_len - 1) * 14 + i * 28, 42, cp_seq[i], 10);
    }
}

// ======================================================================= SPIN!
// Stop the record when the gold star reaches the needle.
static int sp_a, sp_spd, sp_win, sp_stop, sp_hit;

static void spin_init(void) {
    static const u8 SPD[3] = {3, 4, 5};
    static const u8 WIN[3] = {18, 13, 10};
    sp_a = rnd(256) << 8;
    sp_spd = SPD[m_diff] << 8;
    sp_win = WIN[m_diff];
    sp_stop = 0; sp_hit = 0;
}

static void spin_update(void) {
    if (!sp_stop) {
        int s = sp_spd;
        if (m_diff == 2) s += isin(m_t * 3) * 3;
        sp_a += s;
    }
    if (m_result) return;
    if (HIT(KEY_A)) {
        sp_stop = 1;
        int d = ((sp_a >> 8) - 192) & 255;
        if (d > 128) d -= 256;
        if (iabs(d) <= sp_win) { micro_win(); sfx(SFX_DING); sp_hit = 1; }
        else { micro_lose(); sfx(SFX_SCRATCH); }
    }
}

static void spin_draw(void) {
    int cx = 104, cy = 86;
    if (!bg_cached(1)) {
        bg_pattern(PAT_DIAG, C_BLUE, C_NAVY, 14, 0, 0);
        rect_o(18, 18, 200, 136, C_BROWN);
        fill_rect(18, 18, 200, 4, C_TAN);
        fill_circle(cx, cy, 64, C_BLACK);
        fill_circle(cx, cy, 62, C_DGRAY);
        fill_circle(cx, cy, 59, C_BLACK);
        for (int r = 54; r > 22; r -= 6) { fill_circle(cx, cy, r, C_DGRAY); fill_circle(cx, cy, r - 1, C_BLACK); }
        fill_tri(cx - 6, cy - 72, cx + 6, cy - 72, cx, cy - 64, C_LIME);
        blob(196, 130, 8, 8, C_GRAY);
        fill_rect(176, 70, 30, 6, C_BLACK);
        bg_store(1);
    }
    int a = sp_a >> 8;
    blob(cx, cy, 16, 16, C_RED);
    googly(cx + (icos(a + 100) * 7 >> 8), cy + (isin(a + 100) * 7 >> 8), 4, 0, 0);
    googly(cx + (icos(a + 156) * 7 >> 8), cy + (isin(a + 156) * 7 >> 8), 4, 0, 0);
    fill_circle(cx, cy, 2, C_WHITE);
    // star sticker
    int sx = cx + (icos(a) * 44 >> 8), sy = cy + (isin(a) * 44 >> 8);
    draw_star(sx, sy, 10, C_BLACK, a);
    draw_star(sx, sy, 8, C_GOLD, a);
    // tonearm
    blob(196, 36, 10, 10, C_LGRAY);
    thick_line(196, 36, cx + 22, cy - 50, 4, C_BLACK);
    thick_line(196, 36, cx + 22, cy - 50, 2, C_LGRAY);
    thick_line(cx + 22, cy - 50, cx + 4, cy - 46, 4, C_LGRAY);
    fill_rect(cx, cy - 50, 6, 6, C_BLACK);
    // pitch slider
    fill_rect(186 + (isin(m_t * 2) >> 6), 66, 6, 14, C_WHITE);
    if (m_result > 0) { burst(sx, sy, 6, m_t - m_rest, C_YELLOW, C_LIME); text_c(120, 4, "WICKY WICKY!", C_YELLOW, C_BLACK, 2); }
    if (m_result < 0) text_c(120, 4, "SCRRRATCH!", C_WHITE, C_BLACK, 2);
}

// ======================================================================= GROOVE!
// Hit the arrows when they reach the top.
#define NGN 6
static int gr_n, gr_t[NGN], gr_l[NGN], gr_st[NGN], gr_win, gr_miss, gr_allow, gr_flash[4], gr_done;
static const u8 LANE_KEY_IDX[4] = {2, 1, 0, 3};   // left, down, up, right

static void groove_init(void) {
    static const u8 T0[6] = {75, 105, 135, 165, 0, 0};
    static const u8 T1[6] = {75, 105, 120, 150, 180, 0};
    static const u8 T2[6] = {75, 90, 105, 135, 150, 180};
    static const u8 WIN[3] = {9, 8, 7};
    const u8 *T = m_diff == 0 ? T0 : m_diff == 1 ? T1 : T2;
    gr_n = 4 + m_diff;
    for (int i = 0; i < gr_n; i++) { gr_t[i] = T[i]; gr_l[i] = rnd(4); gr_st[i] = 0; }
    gr_win = WIN[m_diff];
    gr_miss = 0; gr_allow = m_diff == 2 ? 0 : 1; gr_done = 0;
    for (int i = 0; i < 4; i++) gr_flash[i] = 0;
}

static void groove_update(void) {
    for (int i = 0; i < 4; i++) if (gr_flash[i]) gr_flash[i]--;
    if (m_result) return;
    for (int lane = 0; lane < 4; lane++) {
        if (!HIT(ARROW_KEY[LANE_KEY_IDX[lane]])) continue;
        int hit = 0;
        for (int i = 0; i < gr_n; i++)
            if (!gr_st[i] && gr_l[i] == lane && iabs(gr_t[i] - m_t) <= gr_win) { gr_st[i] = 1; hit = 1; gr_done++; break; }
        if (hit) { gr_flash[lane] = 10; sfx(SFX_CLAP); }
        else { gr_miss++; sfx(SFX_SCRATCH); }
    }
    for (int i = 0; i < gr_n; i++) if (!gr_st[i] && m_t > gr_t[i] + gr_win) { gr_st[i] = 2; gr_miss++; gr_done++; }
    if (gr_miss > gr_allow) micro_lose();
    else if (gr_done >= gr_n) micro_win();
}

static void groove_draw(void) {
    if (!bg_cached(1)) {
        gfx_clear(C_NIGHT);
        for (int i = 0; i < 3; i++)
            fill_tri(40 + i * 80, 0, 40 + i * 80 - 30, 160, 40 + i * 80 + 30, 160, C_DPURPLE);
        for (int s = 0; s < 2; s++) {
            int x = s ? 218 : 22;
            rect_o(x - 16, 60, 32, 70, C_DGRAY);
            blob(x, 80, 10, 10, C_BLACK);
            blob(x, 112, 8, 8, C_BLACK);
        }
        for (int lane = 0; lane < 4; lane++) fill_rect(60 + lane * 40 - 1, 20, 2, 140, C_NAVY);
        bg_store(1);
    }
    if ((m_t % 30) < 5) {   // speakers thump on the beat
        for (int s = 0; s < 2; s++) {
            int x = s ? 218 : 22;
            blob(x, 80, 13, 13, C_BLACK);
            blob(x, 112, 11, 11, C_BLACK);
        }
    }
    for (int lane = 0; lane < 4; lane++) {
        int x = 60 + lane * 40;
        int k = LANE_KEY_IDX[lane];
        if (gr_flash[lane]) blob(x, 28, 16, 16, C_WHITE);
        fill_circle(x, 28, 14, C_BLACK);
        fill_circle(x, 28, 12, C_DGRAY);
        char s[2] = {ARROW_CH[k], 0};
        text_c(x, 22, s, C_GRAY, -1, 2);
    }
    for (int i = 0; i < gr_n; i++) {
        if (gr_st[i] == 1) continue;
        int y = 28 + (gr_t[i] - m_t) * 2;
        if (y > 170 || y < -20) continue;
        int x = 60 + gr_l[i] * 40;
        arrow_icon(x, y, LANE_KEY_IDX[gr_l[i]], 12);
        if (gr_st[i] == 2) text(x - 6, y - 3, "X", C_BLACK, 1);
    }
    for (int lane = 0; lane < 4; lane++) if (gr_flash[lane] > 4) text_c(60 + lane * 40, 46, "NICE", C_YELLOW, C_BLACK, 1);
    for (int i = 0; i <= gr_allow; i++) blob(8, 140 - i * 12, 4, 4, i < gr_allow + 1 - gr_miss ? C_RED : C_DGRAY);
}

// ======================================================================= BOSS: DANCE!
// A full song with DJ Socks. Hit A / B notes on the beat.
static const char *const CHART[3] = {
    "........" "a.a.a.a." "a.a...a." "a.a.a.a." "a...a..." "a.a.a.a." "a.a.a..." "a.a.a.a.",
    "........" "a.ab.a.b" "b.ba.b.a" "a.bab.a." "a.ab.a.b" "b.a.a..." "a.ab.a.b" "a.bab...",
    "........" "a.abba.b" "b.ba.bab" "a.bab.ab" "a.abbaab" "b.a.a.bb" "a.abba.b" "a.baba..",
};
#define DN_MAX 64
static u8 dn_k[DN_MAX], dn_st[DN_MAX];
static s16 dn_t[DN_MAX];
static int dn_n, dn_hit, dn_bad, dn_fb, dn_fbt, dn_streak, dn_end;

static void dance_init(void) {
    snd_play(&SONG_SOCKHOP);
    dn_n = 0;
    const char *c = CHART[m_diff];
    for (int i = 0; c[i] && dn_n < DN_MAX; i++) {
        if (c[i] == '.') continue;
        dn_k[dn_n] = c[i] == 'a' ? 0 : 1;
        dn_t[dn_n] = i * 15 + 1;
        dn_st[dn_n] = 0;
        dn_n++;
    }
    dn_hit = 0; dn_bad = 0; dn_fb = 0; dn_fbt = 0; dn_streak = 0; dn_end = 0;
}

static void dance_update(void) {
    if (dn_fbt) dn_fbt--;
    if (m_result) return;
    for (int b = 0; b < 2; b++) {
        if (!HIT(b ? KEY_B : KEY_A)) continue;
        int best = -1, bd = 99;
        for (int i = 0; i < dn_n; i++) {
            if (dn_st[i] || dn_k[i] != b) continue;
            int d = iabs(dn_t[i] - m_t);
            if (d < bd) { bd = d; best = i; }
        }
        if (best >= 0 && bd <= 8) {
            dn_st[best] = 1; dn_hit++; dn_streak++;
            dn_fb = bd <= 3 ? 1 : 2; dn_fbt = 20;
            sfx(SFX_CLAP);
        } else { dn_bad++; dn_streak = 0; dn_fb = 3; dn_fbt = 20; sfx(SFX_SCRATCH); }
    }
    for (int i = 0; i < dn_n; i++) if (!dn_st[i] && m_t > dn_t[i] + 8) { dn_st[i] = 2; dn_streak = 0; dn_fb = 3; dn_fbt = 20; }
    if (m_t >= 64 * 15 + 30) {
        static const u8 NEED[3] = {70, 75, 80};
        int score = (dn_hit * 100 - dn_bad * 40) / dn_n;
        dn_end = score;
        if (score >= NEED[m_diff]) { micro_win(); sfx(SFX_COIN); }
        else { micro_lose(); sfx(SFX_BUZZ); }
        snd_stop();
    }
}

static void dance_draw(void) {
    if (!bg_cached(1)) {
        // the spotlights use the rainbow palette entries, so they still flash colours while cached
        gfx_clear(C_NIGHT);
        for (int i = 0; i < 4; i++)
            fill_tri(30 + i * 60, 0, 30 + i * 60 - 24, 124, 30 + i * 60 + 24, 124, C_RB0 + i * 2);
        fill_rect(0, 116, 240, 44, C_NAVY);
        // crowd of socks
        for (int i = 0; i < 9; i++) {
            int x = 12 + i * 27;
            if (i == 3 || i == 4 || i == 5) continue;
            blob(x, 118, 8, 14, (i & 1) ? C_PINK : C_LGRAY);
            googly(x, 110, 3, 0, 0);
        }
        bg_store(1);
    }
    int mood = m_result > 0 ? 1 : m_result < 0 ? 2 : (dn_streak >= 4 ? 1 : (dn_fbt && dn_fb == 3 ? 2 : 0));
    host_draw(HOST_SOCKS, 120, 70, mood, m_t);
    // note highway
    fill_rect(0, 128, 240, 22, C_BLACK);
    fill_rect(0, 130, 240, 18, C_DGRAY);
    int beatpulse = ((m_t % 30) < 5) ? 2 : 0;
    fill_circle(40, 139, 10 + beatpulse, C_WHITE);
    fill_circle(40, 139, 8 + beatpulse, C_DGRAY);
    for (int i = 0; i < dn_n; i++) {
        if (dn_st[i] == 1) continue;
        int x = 40 + (dn_t[i] - m_t) * 2;
        if (x < -10 || x > 250) continue;
        blob(x, 139, 7, 7, dn_k[i] ? C_BLUE : C_RED);
        text(x - 2, 136, dn_k[i] ? "B" : "A", C_WHITE, 1);
        if (dn_st[i] == 2) text(x - 2, 126, "X", C_RED, 1);
    }
    if (dn_fbt) {
        static const char *const FB[4] = {"", "PERFECT!", "OK!", "MISS"};
        static const u8 FC[4] = {0, C_YELLOW, C_LIME, C_RED};
        text_c(40, 112 - (20 - dn_fbt) / 4, FB[dn_fb], FC[dn_fb], C_BLACK, 1);
    }
    // progress + score
    int p = clamp(m_t * 236 / (64 * 15), 0, 236);
    fill_rect(2, 2, 236, 4, C_DGRAY);
    fill_rect(2, 2, p, 4, C_LIME);
    char b[12];
    int sc = dn_n ? (dn_hit * 100) / dn_n : 0;
    itoa_s(sc, b);
    int k = 0;
    while (b[k]) k++;
    b[k++] = '%'; b[k] = 0;
    text_o(196, 10, b, C_WHITE, C_BLACK, 1);
    if (m_t < 110) text_c(120, 10, "HIT A AND B ON THE BEAT!", C_YELLOW, C_BLACK, 1);
    if (m_result) text_c(120, 20, m_result > 0 ? "WHAT A PARTY!" : "PARTY FOUL!", m_result > 0 ? C_YELLOW : C_RED, C_BLACK, 2);
}

const Micro M_CROAK  = {"CROAK!",  "FROG CHOIR",      HOST_SOCKS, CT_A, 8, 0, croak_init, croak_update, croak_draw};
const Micro M_COPY   = {"COPY!",   "SOCK SHUFFLE",    HOST_SOCKS, CT_DPAD | CT_A, 10, 0, copy_init, copy_update, copy_draw};
const Micro M_SPIN   = {"SPIN!",   "STAR SCRATCH",    HOST_SOCKS, CT_A, 8, 0, spin_init, spin_update, spin_draw};
const Micro M_GROOVE = {"GROOVE!", "ARROW PARTY",     HOST_SOCKS, CT_DPAD, 8, 0, groove_init, groove_update, groove_draw};
const Micro M_DANCE  = {"DANCE!",  "SOCK HOP",        HOST_SOCKS, CT_A, 0, MF_BOSS | MF_NOMUSIC, dance_init, dance_update, dance_draw};
