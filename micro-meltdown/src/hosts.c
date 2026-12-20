// The five hosts, drawn from primitives. mood: 0 idle, 1 happy, 2 sad, 3 fired up.
#include "game.h"

const char *const HOST_NAME[HOST_COUNT] = {"BLORPO", "GRANNY KICKS", "TOASTBOT 3000", "MADAME NOODLE", "DJ SOCKS"};

static const u8 HC1[HOST_COUNT] = {C_PURPLE, C_TEAL, C_ORANGE, C_MAGENTA, C_BLUE};
static const u8 HC2[HOST_COUNT] = {C_LPURPLE, C_MINT, C_YELLOW, C_LPINK, C_CYAN};
u8 host_color(int h) { return HC1[h]; }
u8 host_color2(int h) { return HC2[h]; }

static void arm(int x0, int y0, int ang, int len, int c) {
    int x1 = x0 + (icos(ang) * len >> 8), y1 = y0 + (isin(ang) * len >> 8);
    thick_line(x0, y0, x1, y1, 7, C_BLACK);
    thick_line(x0, y0, x1, y1, 4, c);
    fill_circle(x1, y1, 5, C_BLACK);
    fill_circle(x1, y1, 3, c);
}

// ------------------------------------------------------------------ BLORPO
static void draw_blorpo(int x, int y, int mood, int t) {
    int bob = isin(t * 6) * 2 >> 8;
    if (mood == 1) bob = -(iabs(isin(t * 8)) * 6 >> 8);
    if (mood == 3) bob = isin(t * 20) >> 7;
    y += bob;
    // feet
    for (int i = -1; i <= 1; i++) blob(x + i * 16, y + 28, 7, 5, C_DPURPLE);
    // arms
    int sw = isin(t * 10) >> 3;
    if (mood == 1) { arm(x - 30, y, 160 + sw / 2, 22, C_PURPLE); arm(x + 30, y, 96 - sw / 2 + 256 - 64, 22, C_PURPLE); }
    else if (mood == 2) { arm(x - 30, y + 4, 110, 20, C_PURPLE); arm(x + 30, y + 4, 20, 20, C_PURPLE); }
    else if (mood == 3) { arm(x - 30, y, 140 + sw, 22, C_PURPLE); arm(x + 30, y, 244 - sw, 22, C_PURPLE); }
    else { arm(x - 30, y + 2, 120 + sw / 3, 20, C_PURPLE); arm(x + 30, y + 2, 8 - sw / 3, 20, C_PURPLE); }
    // body
    blob(x, y, 34, 30, C_PURPLE);
    fill_ellipse(x - 12, y - 14, 10, 6, C_LPURPLE);
    // antenna
    int aw = isin(t * 7) >> 5;
    thick_line(x, y - 30, x + aw, y - 46, 3, C_BLACK);
    blob(x + aw, y - 48, 5, 5, C_LIME);
    // beanie + propeller
    half_ellipse(x + 16, y - 26, 10, 1, C_BLACK);
    fill_ellipse(x + 16, y - 26, 10, 7, C_BLACK);
    fill_ellipse(x + 16, y - 26, 8, 5, C_RED);
    fill_rect(x + 9, y - 27, 15, 2, C_YELLOW);
    int pw = icos(t * 24) * 12 >> 8;
    fill_ellipse(x + 16, y - 33, iabs(pw) + 1, 2, C_CYAN);
    fill_rect(x + 15, y - 33, 3, 3, C_BLACK);
    // eye
    if (mood == 2) {
        googly(x, y - 6, 14, 0, 220);
        fill_ellipse(x, y - 14, 15, 8, C_PURPLE);
        thick_line(x - 15, y - 9, x + 15, y - 9, 3, C_BLACK);
    } else if (mood == 3) {
        googly(x, y - 6, 14, isin(t * 30) >> 1, 0);
        thick_line(x - 16, y - 24, x + 4, y - 18, 4, C_BLACK);
    } else googly_w(x, y - 6, 14, 0);
    // mouth
    if (mood == 2) frown(x, y + 16, 9);
    else if (mood == 0) grin(x, y + 12, 9, 5, 1);
    else grin(x, y + 11, 13, 9, 1);
}

// ------------------------------------------------------------------ GRANNY KICKS
static void draw_granny(int x, int y, int mood, int t) {
    int bob = isin(t * 6) * 2 >> 8;
    if (mood == 1) bob = -(iabs(isin(t * 8)) * 5 >> 8);
    y += bob;
    // tracksuit body
    blob(x, y + 34, 26, 16, C_TEAL);
    thick_line(x - 18, y + 22, x - 22, y + 48, 3, C_WHITE);
    thick_line(x + 18, y + 22, x + 22, y + 48, 3, C_WHITE);
    // whistle
    thick_line(x - 8, y + 18, x, y + 30, 1, C_BLACK);
    thick_line(x + 8, y + 18, x, y + 30, 1, C_BLACK);
    blob(x, y + 32, 4, 3, C_GOLD);
    // arms
    if (mood == 1 || mood == 3) {
        int pump = isin(t * 12) >> 5;
        arm(x + 24, y + 28, 200 + pump, 26, C_SKIN);
        arm(x - 24, y + 28, 100, 18, C_SKIN);
    } else if (mood == 2) {
        arm(x - 24, y + 28, 230, 26, C_SKIN);
        arm(x + 24, y + 28, 70, 18, C_SKIN);
    } else {
        arm(x - 24, y + 30, 120, 18, C_SKIN);
        arm(x + 24, y + 30, 60, 18, C_SKIN);
    }
    // hair bun + streak
    blob(x, y - 30, 14, 10, C_LGRAY);
    blob(x - 22, y - 16, 8, 10, C_LGRAY);
    blob(x + 22, y - 16, 8, 10, C_LGRAY);
    fill_rect(x - 3, y - 40, 6, 12, C_MAGENTA);
    // head
    blob(x, y - 4, 24, 24, C_SKIN);
    fill_rect(x - 22, y - 20, 45, 7, C_BLACK);
    fill_rect(x - 22, y - 19, 45, 5, C_RED);
    fill_rect(x - 2, y - 19, 5, 5, C_WHITE);
    // glasses with googly eyes
    thick_line(x - 2, y - 4, x + 2, y - 4, 2, C_BLACK);
    fill_circle(x - 10, y - 4, 10, C_BLACK);
    fill_circle(x - 10, y - 4, 8, C_WHITE);
    fill_circle(x + 10, y - 4, 10, C_BLACK);
    fill_circle(x + 10, y - 4, 8, C_WHITE);
    if (mood == 2) { googly(x - 10, y - 4, 7, 0, 230); googly(x + 10, y - 4, 7, 0, 230); }
    else { googly_w(x - 10, y - 4, 7, 5); googly_w(x + 10, y - 4, 7, 6); }
    fill_ellipse(x - 18, y + 8, 4, 3, C_SALMON);
    fill_ellipse(x + 18, y + 8, 4, 3, C_SALMON);
    blob(x, y + 5, 4, 4, C_SALMON);
    if (mood == 2) frown(x, y + 15, 7);
    else { grin(x, y + 11, 10, mood ? 7 : 4, 2); fill_rect(x + 2, y + 11, 5, 4, C_GOLD); }
}

// ------------------------------------------------------------------ TOASTBOT 3000
static void draw_toast(int x, int y, int mood, int t) {
    int bob = (mood == 3) ? (isin(t * 24) >> 7) : (isin(t * 6) * 2 >> 8);
    y += bob;
    // legs
    thick_line(x - 18, y + 26, x - 22, y + 42, 4, C_BLACK);
    thick_line(x + 18, y + 26, x + 22, y + 42, 4, C_BLACK);
    blob(x - 24, y + 42, 7, 3, C_RED);
    blob(x + 24, y + 42, 7, 3, C_RED);
    // toast slices popping
    int pop = mood == 1 ? 10 + (iabs(isin(t * 10)) * 8 >> 8) : (mood == 3 ? 6 : 2);
    for (int i = -1; i <= 1; i += 2) {
        int sx = x + i * 12;
        rect_o(sx - 8, y - 32 - pop, 16, 16, C_TOAST2);
        blob(sx - 4, y - 32 - pop, 4, 3, C_TOAST2);
        blob(sx + 4, y - 32 - pop, 4, 3, C_TOAST2);
        fill_rect(sx - 7, y - 32 - pop, 14, 12, C_TOAST2);
    }
    // body
    fill_rect(x - 36, y - 26, 72, 54, C_BLACK);
    fill_rect(x - 38, y - 22, 76, 46, C_BLACK);
    fill_rect(x - 34, y - 24, 68, 50, C_LGRAY);
    fill_rect(x - 36, y - 20, 72, 42, C_LGRAY);
    fill_rect(x - 30, y - 20, 6, 38, C_WHITE);
    fill_rect(x + 24, y - 20, 10, 42, C_GRAY);
    // slots
    fill_rect(x - 22, y - 26, 20, 4, C_BLACK);
    fill_rect(x + 2, y - 26, 20, 4, C_BLACK);
    // antenna
    thick_line(x - 30, y - 24, x - 38, y - 44, 2, C_BLACK);
    fill_circle(x - 38, y - 46, 4, C_BLACK);
    fill_circle(x - 38, y - 46, 3, ((t >> 4) & 1) ? C_RED : C_DRED);
    // lever
    fill_rect(x + 36, y - 12 + (mood == 2 ? 18 : 0), 8, 5, C_BLACK);
    blob(x + 46, y - 10 + (mood == 2 ? 18 : 0), 4, 4, C_RED);
    // face panel
    rect_o(x - 22, y - 14, 44, 30, C_NAVY);
    if (mood == 2) { googly(x - 10, y - 4, 7, 0, 220); googly(x + 10, y - 4, 7, 0, 220); }
    else if (mood == 3) { googly(x - 10, y - 4, 7, -200, 0); googly(x + 10, y - 4, 7, 200, 0); }
    else { googly_w(x - 10, y - 4, 7, 7); googly_w(x + 10, y - 4, 7, 8); }
    // LED mouth
    static const s8 SMILE[7] = {0, 2, 3, 3, 3, 2, 0};
    for (int i = 0; i < 7; i++) {
        int my = mood == 2 ? y + 12 - SMILE[i] / 2 : y + 8 + (mood ? SMILE[i] : SMILE[i] / 2);
        fill_rect(x - 14 + i * 4, my, 3, 2, C_LIME);
    }
    // smoke when sad
    if (mood == 2) {
        for (int i = 0; i < 3; i++) {
            int sy = y - 34 - ((t * 2 + i * 14) % 40);
            fill_circle(x - 12 + i * 12 + (isin(t * 4 + i * 80) >> 6), sy, 5 + i, C_GRAY);
        }
    }
}

// ------------------------------------------------------------------ MADAME NOODLE
static void draw_noodle(int x, int y, int mood, int t) {
    int bob = isin(t * 5) * 2 >> 8;
    if (mood == 1) bob = -(iabs(isin(t * 8)) * 5 >> 8);
    y += bob;
    // crystal meatball
    int mx = x + 40 + (isin(t * 3) >> 6), my = y - 26 + (isin(t * 5) >> 6);
    fill_circle(mx, my, 13 + ((t >> 3) & 1), C_LPURPLE);
    blob(mx, my, 10, 10, C_BROWN);
    fill_circle(mx - 3, my - 3, 3, C_TAN);
    if (mood == 1 || mood == 3) {
        for (int i = 0; i < 4; i++) {
            int a = t * 6 + i * 64;
            fill_rect(mx + (icos(a) * 16 >> 8), my + (isin(a) * 16 >> 8), 3, 3, C_YELLOW);
        }
    }
    // noodle hair mass
    blob(x, y - 8, 32, 28, C_LEMON);
    for (int i = 0; i < 7; i++) {
        int sx = x - 30 + i * 10;
        int prev = y - 20;
        for (int k = 1; k <= 4; k++) {
            int yy = y - 20 + k * 9;
            int xx = sx + (isin(t * 4 + k * 50 + i * 30) * 3 >> 8);
            thick_line(sx + (isin(t * 4 + (k - 1) * 50 + i * 30) * 3 >> 8), prev, xx, yy, 5, C_BLACK);
            thick_line(sx + (isin(t * 4 + (k - 1) * 50 + i * 30) * 3 >> 8), prev, xx, yy, 3, C_YELLOW);
            prev = yy;
        }
    }
    // face
    blob(x, y - 4, 18, 18, C_CREAM);
    // headscarf with gem
    half_ellipse(x, y - 30, 24, 1, C_BLACK);
    fill_ellipse(x, y - 30, 26, 10, C_BLACK);
    fill_ellipse(x, y - 30, 24, 8, C_PURPLE);
    fill_rect(x - 24, y - 28, 49, 3, C_MAGENTA);
    blob(x, y - 34, 4, 5, C_CYAN);
    if (mood == 2) {
        googly(x - 7, y - 6, 5, 0, 220);
        googly(x + 7, y - 6, 5, 0, 220);
        fill_rect(x - 9, y + 2 + ((t >> 1) % 10), 2, 4, C_SKY);
        fill_rect(x + 8, y + 2 + ((t >> 1) % 10), 2, 4, C_SKY);
    } else { googly_w(x - 7, y - 6, 5, 9); googly_w(x + 7, y - 6, 5, 10); }
    fill_ellipse(x - 12, y + 3, 3, 2, C_PINK);
    fill_ellipse(x + 12, y + 3, 3, 2, C_PINK);
    if (mood == 2) frown(x, y + 9, 5);
    else grin(x, y + 6, 6, mood ? 5 : 3, 0);
    // bowl
    half_ellipse(x, y + 12, 44, 30, C_BLACK);
    half_ellipse(x, y + 12, 41, 27, C_RED);
    fill_ellipse(x, y + 12, 44, 6, C_BLACK);
    fill_ellipse(x, y + 12, 41, 4, C_DRED);
    for (int i = 0; i < 6; i++) {
        int zx = x - 30 + i * 12;
        thick_line(zx, y + 24, zx + 6, y + 30, 2, C_WHITE);
        thick_line(zx + 6, y + 30, zx + 12, y + 24, 2, C_WHITE);
    }
    fill_rect(x - 14, y + 40, 28, 4, C_BLACK);
}

// ------------------------------------------------------------------ DJ SOCKS
static void draw_socks(int x, int y, int mood, int t) {
    int beat = (t % 30) < 6;
    int bob = beat ? 2 : 0;
    if (mood == 2) bob = isin(t * 3) >> 7;
    y += bob;
    // turntable
    rect_o(x - 40, y + 30, 80, 16, C_DGRAY);
    fill_ellipse(x - 14, y + 34, 18, 5, C_BLACK);
    int ra = t * 12;
    thick_line(x - 14, y + 34, x - 14 + (icos(ra) * 14 >> 8), y + 34 + (isin(ra) * 4 >> 8), 1, C_RED);
    fill_rect(x + 14, y + 33, 20, 3, C_LIME);
    fill_rect(x + 14 + (isin(t * 4) * 8 >> 8) + 8, y + 31, 4, 7, C_WHITE);
    // sock body with stripes
    int cx = x, cy = y - 6, rx = 24, ry = 38;
    fill_ellipse(cx, cy, rx + 2, ry + 2, C_BLACK);
    int band = 0, bc = 0;
    for (int dy = -ry; dy <= ry; dy++) {
        int hw = ell_hw(rx, ry, dy);
        int c = bc == 0 ? C_RED : bc == 1 ? C_WHITE : C_BLUE;
        if (dy > ry - 14) c = C_WHITE;
        hspan(cx - hw, cx + hw, cy + dy, c);
        if (++band == 7) { band = 0; if (++bc == 3) bc = 0; }
    }
    // mouth (puppet)
    int open = mood == 2 ? 2 : (beat ? 9 : 4);
    if (mood == 3) open = 6 + (isin(t * 20) >> 6);
    fill_ellipse(x, y + 2, 20, open + 2, C_BLACK);
    fill_ellipse(x, y + 2, 18, open, C_DRED);
    if (open > 3) fill_ellipse(x, y + 2 + open / 2, 9, open / 2, C_PINK);
    // eyes / shades
    if (mood == 1 || mood == 3) {
        fill_rect(x - 20, y - 26, 40, 4, C_BLACK);
        blob(x - 9, y - 20, 9, 6, C_BLACK);
        blob(x + 9, y - 20, 9, 6, C_BLACK);
        fill_rect(x - 14, y - 23, 4, 2, C_WHITE);
        fill_rect(x + 4, y - 23, 4, 2, C_WHITE);
    } else if (mood == 2) {
        googly(x - 9, y - 20, 7, 0, 230);
        googly(x + 9, y - 20, 7, 0, 230);
    } else {
        googly_w(x - 9, y - 20, 7, 11);
        googly_w(x + 9, y - 20, 7, 12);
    }
    // headphones
    for (int a = 136; a <= 248; a += 14) {
        int a2 = a + 14;
        thick_line(x + (icos(a) * 30 >> 8), cy - 4 + (isin(a) * 40 >> 8), x + (icos(a2) * 30 >> 8),
                   cy - 4 + (isin(a2) * 40 >> 8), 5, C_BLACK);
    }
    blob(x - 27, y - 18, 6, 10, C_MAGENTA);
    blob(x + 27, y - 18, 6, 10, C_MAGENTA);
    // music notes floating
    if (mood != 2) {
        for (int i = 0; i < 2; i++) {
            int nx = x + 34 + i * 10, ny = y - 30 - ((t + i * 20) % 40);
            fill_circle(nx, ny, 3, C_BLACK);
            fill_rect(nx + 2, ny - 9, 2, 9, C_BLACK);
        }
    }
}

void host_draw(int host, int x, int y, int mood, int t) {
    switch (host) {
    case HOST_BLORPO: draw_blorpo(x, y, mood, t); break;
    case HOST_GRANNY: draw_granny(x, y, mood, t); break;
    case HOST_TOAST:  draw_toast(x, y, mood, t); break;
    case HOST_NOODLE: draw_noodle(x, y, mood, t); break;
    default:          draw_socks(x, y, mood, t); break;
    }
}
