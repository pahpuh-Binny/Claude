// MICRO MELTDOWN - main flow: title, TV-channel menu, story, stage runner.
#include "game.h"

int m_t, m_len, m_diff, m_result, m_rest;
u16 k_held, k_hit;
static u16 f_held, f_hit;
static int frames, pace = 1, pace_hold;
volatile u32 g_vblanks;
volatile u16 g_keycur, g_keyhits;
volatile u32 g_prof[4];   // debug: cycles spent in logic / drawing for the last frame
static inline void prof_start(void) {
    REG16(0x04000102) = 0; REG16(0x04000106) = 0;
    REG16(0x04000100) = 0; REG16(0x04000104) = 0;
    REG16(0x04000106) = 0x84; REG16(0x04000102) = 0x80;
}
static inline u32 prof_read(void) { return REG16(0x04000100) | (REG16(0x04000104) << 16); }
#ifdef DEBUG_LAG
static u32 dbg_last, dbg_lag, dbg_show;
#endif

__attribute__((used, aligned(4))) const char SAVE_TYPE_TAG[] = "SRAM_V113";

// ------------------------------------------------------------------ utils
static u32 rng_state = 0x2545F491;
u32 rnd32(void) {
    u32 x = rng_state;
    x ^= x << 13; x ^= x >> 17; x ^= x << 5;
    return rng_state = x;
}
int rnd(int n) { return n <= 1 ? 0 : (int)((rnd32() >> 8) % (u32)n); }
int rrange(int a, int b) { return a + rnd(b - a + 1); }
void rnd_seed(u32 s) { rng_state = s ? s : 0x2545F491; }
int beat_steps(void) { return 30; }
void micro_win(void) { if (!m_result) { m_result = 1; m_rest = m_t; } }
void micro_lose(void) { if (!m_result) { m_result = -1; m_rest = m_t; } }

// ------------------------------------------------------------------ save
Save g_save;
static u8 save_sum(void) {
    const u8 *p = (const u8 *)&g_save;
    u8 s = 0x5A;
    for (u32 i = 0; i < __builtin_offsetof(Save, sum); i++) s = (u8)(s * 31 + p[i]);
    return s;
}
void save_load(void) {
    u8 *p = (u8 *)&g_save;
    for (u32 i = 0; i < sizeof(Save); i++) p[i] = SRAM[i];
    if (g_save.magic != 0x544C454D || g_save.sum != save_sum()) {
        for (u32 i = 0; i < sizeof(Save); i++) p[i] = 0;
        g_save.magic = 0x544C454D;
        g_save.unlocked = 1;
    }
#ifdef DEBUG_UNLOCK
    g_save.unlocked = 6;
    g_save.seen = 0x01FFFFFF;
#endif
}
void save_write(void) {
    g_save.sum = save_sum();
    const u8 *p = (const u8 *)&g_save;
    for (u32 i = 0; i < sizeof(Save); i++) SRAM[i] = p[i];
}

// ------------------------------------------------------------------ scenes
enum { SC_TITLE, SC_MENU, SC_INTRO, SC_RUN, SC_RESULT, SC_PRACTICE };
static int scene, st;
static int menu_ch, menu_static;
static int prac_sel, prac_lvl, prac_top;
static int paused;

static void go(int s) { scene = s; st = 0; }
static void music(void) { for (int i = 0; i < frames; i++) snd_step(); }

#define CH_MELTDOWN 5
#define CH_PRACTICE 6
#define CH_COUNT 7

static const char *const INTRO[6] = {
    "BLORPO HERE! MY SAUCER CRASHED\nINTO A LAUNDROMAT. TO PAY FOR\nTHE REPAIRS, I MAKE THE WORLD'S\nSHORTEST VIDEO GAMES.\nTEST 'EM FOR ME, EARTHLING!",
    "GRANNY KICKS IN THE HOUSE!\nI'VE RUN 900 MARATHONS AND I\nAM NOT EVEN WARMED UP YET.\nLET'S GET SWEATY, KIDDO!\nHUP! HUP! HUP!",
    "GREETINGS. I AM TOASTBOT 3000.\nPRIME DIRECTIVE: TOAST.\nBACKUP DIRECTIVE: ALSO TOAST.\nPLEASE TEST MY NON-TOAST\nGAMES. BEEP BOOP.",
    "AH... A VISITOR. THE MEATBALL\nOF DESTINY REVEALS YOUR FATE.\nIT SAYS: TINY GAMES. VERY TINY.\nIT ALSO SAYS: MORE PARMESAN.\nLET US BEGIN!",
    "YO YO YO! DJ SOCKS ON THE DECKS!\nTHE DRYER ATE MY OTHER HALF,\nBUT IT NEVER ATE MY RHYTHM.\nKEEP IT ON THE BEAT, FRIEND!\nDROP IT!",
    "MELTDOWN MODE! EVERY GAME,\nEVERY HOST, FASTER AND\nFASTER, UNTIL YOUR THUMBS\nMELT. HOW LONG CAN YOU LAST?\nBLORP BLORP!",
};

static const char *const QUIP_WIN[HOST_COUNT][3] = {
    {"BLORPTASTIC!", "ZIP ZAP ZOP!", "YOU'RE A NATURAL!"},
    {"HUP HUP HUP!", "NO PAIN, NO GAIN!", "THAT'S MY KIDDO!"},
    {"TOAST-TASTIC.", "EFFICIENCY: 100%", "BEEP BOOP. NICE."},
    {"MAGNIFICO!", "THE MEATBALL\nAPPROVES!", "DESTINY: YUMMY"},
    {"FRESH!", "ON THE ONE!", "SOCK-TACULAR!"},
};
static const char *const QUIP_LOSE[HOST_COUNT][3] = {
    {"BLEH...", "MY ANTENNA\nHURTS.", "OOF!"},
    {"WALK IT OFF!", "BACK IN MY DAY...", "TSK TSK!"},
    {"ERROR: NO SKILL", "CRUMBS.", "RECALIBRATING..."},
    {"MAMMA MIA...", "I FORESAW THIS.", "THE SAUCE IS\nCLOUDY..."},
    {"OFF BEAT, FRIEND", "SCRATCH THAT!", "WOMP WOMP."},
};

// ------------------------------------------------------------------ stage runner
enum { PH_INTER, PH_ANNOUNCE, PH_MICRO };
enum { ANN_NONE, ANN_SPEED, ANN_LEVEL, ANN_BOSS };
enum { RUN_STORY, RUN_MELTDOWN, RUN_PRACTICE };

typedef struct {
    int kind, stage, host;
    int lives, score, count, speed, diff, loop, since_boss;
    int phase, pt, last, ann, quip;
    int cur, last_game, boss, boss_next, endless, done;
    int pool[MICRO_COUNT], npool, bag[MICRO_COUNT], nbag;
    int prev_best, newbest, unlocked_now;
} Run;
static Run R;
static int spd_acc;
static const u16 SPEEDS[6] = {256, 290, 328, 370, 416, 466};
static const Micro *cur;

static const Song *const HOST_LOOP[HOST_COUNT] = {&SONG_MLOOP3, &SONG_MLOOP1, &SONG_MLOOP4, &SONG_MLOOP2, &SONG_MLOOP2};

static int bag_draw(void) {
    if (R.nbag == 0) {
        for (int i = 0; i < R.npool; i++) R.bag[i] = R.pool[i];
        R.nbag = R.npool;
        for (int i = R.nbag - 1; i > 0; i--) {
            int j = rnd(i + 1), t = R.bag[i];
            R.bag[i] = R.bag[j]; R.bag[j] = t;
        }
        if (R.nbag > 1 && R.bag[R.nbag - 1] == R.last_game) {
            int t = R.bag[0]; R.bag[0] = R.bag[R.nbag - 1]; R.bag[R.nbag - 1] = t;
        }
    }
    return R.bag[--R.nbag];
}

static void pick_next(void) {
    if (R.boss_next) R.cur = R.boss;
    else R.cur = bag_draw();
    if (R.kind != RUN_STORY) R.host = GAMES[R.cur]->host;
}

static void run_start(int kind, int stage) {
    for (u32 i = 0; i < sizeof(R); i++) ((u8 *)&R)[i] = 0;
    R.kind = kind;
    R.stage = stage;
    R.lives = 4;
    R.last_game = -1;
    if (kind == RUN_STORY) {
        R.host = stage;
        for (int i = 0; i < MICRO_COUNT; i++)
            if (GAMES[i]->host == stage) R.pool[R.npool++] = i;
        R.boss = MICRO_COUNT + stage;
        R.endless = (g_save.cleared >> stage) & 1;
        R.prev_best = g_save.best[stage];
    } else if (kind == RUN_MELTDOWN) {
        for (int i = 0; i < MICRO_COUNT; i++) R.pool[R.npool++] = i;
        R.boss = MICRO_COUNT + rnd(BOSS_COUNT);
        R.endless = 1;
        R.prev_best = g_save.best[5];
    } else {
        R.pool[R.npool++] = stage;
        R.diff = prac_lvl;
        R.endless = 1;
        if (stage >= MICRO_COUNT) { R.boss = stage; R.boss_next = 1; }
        R.prev_best = g_save.best_game[stage];
    }
    pick_next();
    if (R.boss_next) R.ann = ANN_BOSS;
    R.phase = PH_INTER;
    R.pt = 0;
    spd_acc = 0;
    paused = 0;
    snd_play(&SONG_INTER_WIN);
    go(SC_RUN);
}

static void finish(int res) {
    R.done = res;
    int best_slot = R.kind == RUN_STORY ? R.stage : 5;
    if (R.kind == RUN_PRACTICE) {
        if (R.score > g_save.best_game[R.stage]) { g_save.best_game[R.stage] = R.score > 255 ? 255 : R.score; R.newbest = 1; }
    } else if (R.score > g_save.best[best_slot]) {
        g_save.best[best_slot] = R.score;
        R.newbest = 1;
    }
    if (R.kind == RUN_STORY && res > 0 && !((g_save.cleared >> R.stage) & 1)) {
        g_save.cleared |= 1 << R.stage;
        if (g_save.unlocked < R.stage + 2) { g_save.unlocked = R.stage + 2; R.unlocked_now = R.stage + 1; }
    }
    save_write();
    snd_play(res > 0 ? &SONG_CLEAR : &SONG_GAMEOVER);
    go(SC_RESULT);
}

static void after_game(int won) {
    int was_boss = R.cur >= MICRO_COUNT;
    R.last = won ? 1 : -1;
    R.quip = (R.quip + 1 + rnd(2)) % 3;   // never the same line twice in a row
    R.last_game = R.cur;
    if (won) R.score++;
    else R.lives--;
    R.count++;
    if (R.lives <= 0) { finish(-1); return; }
    R.ann = ANN_NONE;
    if (was_boss) {
        if (R.kind == RUN_PRACTICE) { finish(won ? 1 : -1); return; }
        if (won) {
            if (!R.endless) { finish(1); return; }
            R.loop++;
            R.diff = R.loop > 2 ? 2 : R.loop;
            R.speed = R.loop > 3 ? 3 : R.loop;
            R.since_boss = 0;
            R.boss_next = 0;
            R.ann = ANN_LEVEL;
            if (R.kind == RUN_MELTDOWN) R.boss = MICRO_COUNT + rnd(BOSS_COUNT);
        } else {
            R.boss_next = 1;
            R.ann = ANN_BOSS;
        }
    } else {
        R.since_boss++;
        int s = R.since_boss;
        if (R.kind == RUN_STORY) {
            if (s == 3 || s == 6) { R.speed++; R.ann = ANN_SPEED; }
            if (s == 6 && R.diff < 2) { R.diff++; R.ann = ANN_LEVEL; }
            if (s == 9) { R.boss_next = 1; R.ann = ANN_BOSS; }
        } else if (R.kind == RUN_MELTDOWN) {
            if (s % 5 == 0 && R.speed < 5) { R.speed++; R.ann = ANN_SPEED; }
            if (s == 15) { R.boss_next = 1; R.ann = ANN_BOSS; }
        } else {
            if (s % 4 == 0 && R.speed < 5) { R.speed++; R.ann = ANN_SPEED; }
            if (s % 12 == 0 && R.diff < 2) { R.diff++; R.ann = ANN_LEVEL; }
        }
        if (R.speed > 5) R.speed = 5;
    }
    pick_next();
    R.phase = PH_INTER;
    R.pt = 0;
    snd_play(won ? &SONG_INTER_WIN : &SONG_INTER_LOSE);
    sfx(won ? SFX_COIN : SFX_BUZZ);
}

static void start_micro(void) {
    cur = GAMES[R.cur];
    m_t = 0; m_result = 0; m_rest = 0;
    m_diff = R.diff;
    m_len = cur->beats * 30;
    g_save.seen |= 1u << R.cur;
    rnd32();
    if (!(cur->flags & MF_NOMUSIC)) snd_play(cur->flags & MF_BOSS ? &SONG_BOSS : HOST_LOOP[cur->host]);
    else snd_stop();
    bg_forget();
    cur->init();   // micros with MF_NOMUSIC may start their own song here
    R.phase = PH_MICRO;
    R.pt = 0;
}

static int is_boss_now(void) { return R.phase == PH_MICRO && (cur->flags & MF_BOSS); }

static void run_step(void) {
    R.pt++;
    if (R.phase == PH_INTER) {
        snd_step();
        if (R.pt >= 120) {
            if (R.ann != ANN_NONE) {
                R.phase = PH_ANNOUNCE;
                R.pt = 0;
                snd_play(R.ann == ANN_SPEED ? &SONG_SPEEDUP : R.ann == ANN_LEVEL ? &SONG_LEVELUP : &SONG_BOSSINTRO);
            } else start_micro();
        }
    } else if (R.phase == PH_ANNOUNCE) {
        snd_step();
        if (R.pt >= 120) start_micro();
    } else {
        m_t++;
        cur->update();
#ifdef DEBUG_UNLOCK
        if ((k_held & KEY_SELECT) && m_t > 20) micro_win();   // test cheat: hold SELECT to win
#endif
        snd_step();
        if (cur->flags & MF_BOSS) {
            if (m_result && m_t - m_rest >= 100) after_game(m_result > 0);
        } else {
            int rem = m_len - m_t;
            if (!m_result && rem > 0 && rem <= 90 && rem % 30 == 0) sfx(SFX_TICK);
            if (m_t >= m_len || (m_result && m_t - m_rest >= 40)) {
                if (!m_result) m_result = (cur->flags & MF_SURVIVE) ? 1 : -1;
                after_game(m_result > 0);
            }
        }
    }
}

// ------------------------------------------------------------------ drawing helpers
static void set_stripes(int host) {
    PAL_BG[C_ST0] = PALETTE[host_color(host)];
    PAL_BG[C_ST1] = PALETTE[host_color2(host)];
}

static void confetti(int t, int n) {
    for (int i = 0; i < n; i++) {
        int x = (i * 37 + t * ((i % 3) + 1) + (isin(t * 3 + i * 40) >> 5)) % 250 - 5;
        int y = (i * 53 + t * (2 + (i & 3))) % 180 - 10;
        fill_rect(x, y, 4, 3 + (i & 1), C_RB0 + (i & 7));
    }
}

static void draw_life(int x, int y, int alive, int t, int i) {
    if (alive) {
        int b = (isin(t * 8 + i * 50) * 2) >> 8;
        blob(x, y - 6 + b, 9, 8, C_LIME);
        googly_w(x, y - 8 + b, 4, i);
        fill_rect(x - 3, y - 2 + b, 7, 2, C_BLACK);
    } else {
        fill_ellipse(x, y + 1, 12, 4, C_BLACK);
        fill_ellipse(x, y + 1, 10, 2, C_GRAY);
        text(x - 6, y - 8, "X X", C_DGRAY, 1);
    }
}

static void draw_inter(void) {
    int t = R.pt;
    set_stripes(R.host);
    bg_pattern(PAT_DIAG, C_ST0, C_ST1, 16, (t * 2) & 31, 0);
    fill_rect(0, 128, 240, 32, C_BLACK);
    fill_rect(0, 131, 240, 29, C_DPURPLE);
    for (int i = 0; i < 6; i++) fill_rect(((i * 48 - t * 3) % 288 + 288) % 288 - 24, 140, 24, 3, C_PURPLE);
    int mood = R.last > 0 ? 1 : R.last < 0 ? 2 : 3;
    int hop = (R.last > 0) ? iabs(isin(t * 8)) >> 5 : 0;
    host_draw(R.host, 70, 88 - hop, mood, t);

    // score panel
    char buf[12];
    rect_o(146, 14, 84, 62, C_WHITE);
    fill_rect(146, 14, 84, 14, C_BLACK);
    text_c(188, 17, R.kind == RUN_PRACTICE ? "PRACTICE" : "SCORE", C_YELLOW, -1, 1);
    int sc = (R.last > 0 && t < 12) ? 6 : 5;
    text_c(188, 36 - (sc - 5) * 3, itoa_s(R.score, buf), C_BLACK, -1, sc);
    for (int i = 0; i < 4; i++) draw_life(152 + i * 22, 112, i < R.lives, t, i);

    const char *q;
    if (R.last > 0) q = QUIP_WIN[R.host][R.quip];
    else if (R.last < 0) q = QUIP_LOSE[R.host][R.quip];
    else q = "READY?";
    if (t > 6) {
        int w = text_w(q, 1) + 12;
        int lines = 1;
        for (const char *p = q; *p; p++) if (*p == '\n') lines++;
        int bx = 70 - w / 2;
        if (bx < 4) bx = 4;
        bubble(bx, 6, w, 8 + lines * 9, 84, 40);
        text(bx + 6, 10, q, C_BLACK, 1);
    }
    if (t >= 90 && (t & 4)) text_c(188, 140, "NEXT UP!", C_WHITE, C_BLACK, 1);
}

static void draw_announce(void) {
    int t = R.pt;
    const char *s;
    int c1, c2;
    if (R.ann == ANN_SPEED) { s = "SPEED UP!"; c1 = C_ORANGE; c2 = C_YELLOW; }
    else if (R.ann == ANN_LEVEL) { s = "LEVEL UP!"; c1 = C_TEAL; c2 = C_LIME; }
    else { s = "BOSS GAME!"; c1 = C_DRED; c2 = C_BLACK; }
    bg_rays(120, 80, c1, c2, 16, t * (R.ann == ANN_BOSS ? 1 : 3));
    host_draw(R.host, 120, 112, R.ann == ANN_BOSS ? 3 : 1, t);
    int n = 0;
    while (s[n]) n++;
    int sc = 4;
    int x = 120 - text_w(s, sc) / 2;
    for (int i = 0; i < n; i++) {
        char ch[2] = {s[i], 0};
        int y = 16 + (isin(t * 10 + i * 28) * 5 >> 8);
        text_o(x, y, ch, R.ann == ANN_BOSS ? C_RED : C_RB0 + ((i + (t >> 2)) & 7), C_BLACK, sc);
        x += text_w(ch, sc) + sc;
    }
    if (R.ann == ANN_BOSS && t > 30) text_c(120, 54, GAMES[R.cur]->name, C_WHITE, C_BLACK, 2);
}

static void draw_command(void) {
    if (m_t >= 54) return;
    const char *s = cur->cmd;
    int sc = m_t < 3 ? 6 : m_t < 6 ? 5 : 4;
    while (sc > 2 && text_w(s, sc) > 228) sc--;
    int y = 44 - sc * 3 + (isin(m_t * 16) >> 7);
    text_c(120, y, s, C_YELLOW, C_BLACK, sc);
    int iy = y + sc * 7 + 18, ix = 120;
    int n = ((cur->ctrl & CT_A) != 0) + ((cur->ctrl & (CT_DPAD | CT_LR)) != 0);
    if (n == 2) ix = 106;
    if (cur->ctrl & CT_DPAD) { icon_dpad(ix, iy); ix += 28; }
    else if (cur->ctrl & CT_LR) { icon_lr(ix, iy); ix += 28; }
    if (cur->ctrl & CT_A) icon_a(ix, iy);
    if (cur->ctrl & CT_HOLD) text_c(120, iy + 14, "HOLD!", C_WHITE, C_BLACK, 1);
    if (cur->ctrl & CT_NONE) text_c(120, iy - 4, "DON'T TOUCH!", C_WHITE, C_BLACK, 1);
}

static void draw_timer(void) {
    int rem = m_len - m_t;
    if (rem < 0) rem = 0;
    int w = (rem * 150) / m_len;
    // popsicle melting from the right
    fill_rect(2, 149, 22, 10, C_BLACK);
    fill_rect(4, 151, 20, 6, C_TAN);
    if (w > 0) {
        fill_rect(20, 146, w + 6, 14, C_BLACK);
        fill_rect(22, 148, w + 2, 10, C_PINK);
        fill_rect(22, 148, w + 2, 3, C_LPINK);
        for (int i = 0; i < 4; i++) {
            int dx = 30 + i * 37;
            if (dx < w) fill_rect(22 + dx, 158, 3, 2 + ((m_t / 6 + i) & 3), C_PINK);
        }
        googly_w(22 + w - 10, 152, 3, 1);
        googly_w(22 + w - 3, 152, 3, 2);
    }
    // the melted puddle grows
    int pud = 150 - w;
    if (pud > 0) fill_ellipse(178 + pud / 6, 158, pud / 5 + 2, 2, C_PINK);
    if (!m_result && rem <= 90 && rem > 0) {
        char b[2] = {(char)('0' + (rem + 29) / 30), 0};
        int s = 4 - ((rem % 30) < 6 ? 0 : 1);
        text_c(214, 118 - s * 3, b, C_WHITE, C_BLACK, s);
    }
}

static void draw_stamp(void) {
    if (!m_result) return;
    int t = m_t - m_rest;
    int r = t < 4 ? 14 + t * 4 : 26;
    int good = m_result > 0;
    blob(204, 26, r, r - 4, good ? C_LIME : C_RED);
    if (t >= 4) text_c(204, 23, good ? "NICE!" : "OOPS!", good ? C_DGREEN : C_WHITE, -1, 1);
}

static void draw_run(void) {
    if (R.phase == PH_INTER) draw_inter();
    else if (R.phase == PH_ANNOUNCE) draw_announce();
    else {
        u32 pa = prof_read();
        cur->draw();
        g_prof[1] = prof_read() - pa;
        if (!(cur->flags & MF_BOSS)) draw_timer();
        draw_command();
        draw_stamp();
    }
    if (paused) {
        rect_o(50, 50, 140, 60, C_NAVY);
        text_c(120, 58, "PAUSED", C_YELLOW, C_BLACK, 3);
        text_c(120, 86, "A: KEEP PLAYING", C_WHITE, -1, 1);
        text_c(120, 98, "B: QUIT TO MENU", C_WHITE, -1, 1);
    }
}

// ------------------------------------------------------------------ title
static void draw_title_word(const char *s, int cx, int y, int sc, int t, int drip) {
    int n = 0;
    while (s[n]) n++;
    int x = cx - text_w(s, sc) / 2;
    static const u8 cols[] = {C_YELLOW, C_PINK, C_LIME, C_CYAN, C_ORANGE};
    for (int i = 0; i < n; i++) {
        char ch[2] = {s[i], 0};
        int yy = y + (isin(t * 4 + i * 23) * 3 >> 8);
        int c = cols[i % 5];
        if (drip && (i % 2 == 0)) {
            int len = 6 + ((isin(t * 2 + i * 60) + 256) * 10 >> 9);
            int dx = x + sc * 2 + (i % 3) * sc;
            thick_line(dx, yy + sc * 6, dx, yy + sc * 6 + len, 5, C_BLACK);
            thick_line(dx, yy + sc * 6, dx, yy + sc * 6 + len, 3, c);
        }
        text_o(x, yy, ch, c, C_BLACK, sc);
        x += text_w(ch, sc) + sc;
    }
}

static void draw_title(void) {
    bg_rays(120, 150, C_DPURPLE, C_PURPLE, 20, st);
    draw_title_word("MICRO", 120, 10, 5, st, 0);
    draw_title_word("MELTDOWN!", 120, 52, 4, st + 40, 1);
    host_draw(HOST_BLORPO, 120, 124, 1, st);
    if ((st >> 4) & 1) text_c(120, 148, "PRESS START", C_WHITE, C_BLACK, 1);
    text(2, 150, "V1.0", C_LPURPLE, 1);
}

// ------------------------------------------------------------------ menu (TV)
static const char *ch_name(int ch) {
    if (ch < HOST_COUNT) return HOST_NAME[ch];
    if (ch == CH_MELTDOWN) return "MELTDOWN!";
    return "PRACTICE ROOM";
}
static int ch_locked(int ch) {
    if (ch == CH_PRACTICE) return 0;
    return ch >= g_save.unlocked;
}

static void draw_menu(void) {
    int ch = menu_ch;
    int hc = ch < HOST_COUNT ? ch : HOST_BLORPO;
    set_stripes(ch < HOST_COUNT ? ch : 0);
    bg_pattern(PAT_CHECK, C_ST0, C_ST1, 16, (st >> 1) & 31, st >> 2);
    // antenna
    int wob = isin(st * 3) >> 6;
    thick_line(110, 16, 84 + wob, -4, 4, C_BLACK);
    thick_line(130, 16, 158 - wob, -2, 4, C_BLACK);
    fill_circle(84 + wob, -4, 4, C_RED);
    fill_circle(158 - wob, -2, 4, C_RED);
    // cabinet
    rect_o(24, 14, 192, 118, C_BROWN);
    fill_rect(24, 14, 192, 6, C_TAN);
    fill_rect(28, 128, 10, 10, C_BLACK);
    fill_rect(202, 128, 10, 10, C_BLACK);
    googly_w(104, 10, 7, 3);
    googly_w(136, 10, 7, 4);
    // screen
    fill_rect(32, 22, 144, 104, C_BLACK);
    int sx = 36, sy = 26, sw = 136, sh = 96;
    if (menu_static > 0 || ch_locked(ch)) {
        fill_rect(sx, sy, sw, sh, C_DGRAY);
        for (int i = 0; i < 90; i++) {
            int x = sx + rnd(sw - 6), y = sy + rnd(sh - 2);
            fill_rect(x, y, rrange(2, 8), 2, rnd(2) ? C_WHITE : C_BLACK);
        }
        if (menu_static <= 0) {
            rect_o(sx + 24, sy + 34, sw - 48, 26, C_BLACK);
            text_c(sx + sw / 2, sy + 38, "NO SIGNAL", C_WHITE, -1, 1);
            text_c(sx + sw / 2, sy + 50, "LOCKED", C_RED, -1, 1);
        }
    } else {
        // draw into screen area: background
        if (ch == CH_PRACTICE) {
            fill_rect(sx, sy, sw, sh, C_NAVY);
            for (int i = 0; i < 12; i++) {
                int gx = sx + 10 + (i % 4) * 32, gy = sy + 12 + (i / 4) * 28;
                int c = C_RB0 + ((i + (st >> 3)) & 7);
                rect_o(gx, gy, 20, 16, c);
                text(gx + 7, gy + 5, "?", C_BLACK, 1);
            }
        } else {
            int c1 = ch == CH_MELTDOWN ? C_RB0 + ((st >> 2) & 7) : host_color(ch);
            int c2 = ch == CH_MELTDOWN ? C_BLACK : host_color2(ch);
            fill_rect(sx, sy, sw, sh, c2);
            for (int i = 0; i < 6; i++) {
                int a = st * 2 + i * 43;
                fill_tri(sx + sw / 2, sy + sh / 2, sx + sw / 2 + (icos(a) * 120 >> 8), sy + sh / 2 + (isin(a) * 120 >> 8),
                         sx + sw / 2 + (icos(a + 20) * 120 >> 8), sy + sh / 2 + (isin(a + 20) * 120 >> 8), c1);
            }
            // clear spill outside screen
            fill_rect(0, 22, sx, 104, C_BLACK);
            fill_rect(sx + sw, 22, 176 - sx - sw, 104, C_BLACK);
            fill_rect(32, 22, 144, 4, C_BLACK);
            fill_rect(32, 122, 144, 4, C_BLACK);
            host_draw(hc, sx + sw / 2, sy + 62, ch == CH_MELTDOWN ? 3 : 0, st);
            if (ch == CH_MELTDOWN) text_c(sx + sw / 2, sy + 4, "ALL GAMES!", C_WHITE, C_BLACK, 1);
        }
        text(sx + 3, sy + 3, "CH", C_LIME, 1);
        char b[4] = {(char)('1' + ch), 0};
        text(sx + 17, sy + 3, b, C_LIME, 1);
    }
    // repaint cabinet edges that rays may have touched
    fill_rect(24, 14, 8, 118, C_BROWN);
    fill_rect(176, 14, 40, 118, C_BROWN);
    fill_rect(24, 14, 192, 8, C_BROWN);
    fill_rect(24, 126, 192, 6, C_BROWN);
    fill_rect(24, 14, 192, 4, C_TAN);
    // knobs + speaker
    blob(196, 40, 10, 10, C_GRAY);
    thick_line(196, 40, 196 + (icos(ch * 36) * 8 >> 8), 40 + (isin(ch * 36) * 8 >> 8), 3, C_BLACK);
    blob(196, 70, 7, 7, C_GRAY);
    for (int i = 0; i < 4; i++) fill_rect(186, 88 + i * 8, 20, 3, C_DBROWN);
    // label
    fill_rect(0, 138, 240, 22, C_BLACK);
    const char *nm = ch_locked(ch) ? "? ? ? ? ?" : ch_name(ch);
    text_c(120, 141, nm, C_WHITE, -1, 1);
    char line[40], nb[8];
    if (!ch_locked(ch)) {
        int i = 0;
        const char *p;
        if (ch == CH_PRACTICE) p = "PLAY ANY GAME YOU'VE SEEN";
        else {
            p = "BEST: ";
            while (*p) line[i++] = *p++;
            p = itoa_s(g_save.best[ch == CH_MELTDOWN ? 5 : ch], nb);
            while (*p) line[i++] = *p++;
            if (ch < HOST_COUNT && ((g_save.cleared >> ch) & 1)) { p = "  * CLEARED *"; }
            else p = "";
        }
        while (*p) line[i++] = *p++;
        line[i] = 0;
        text_c(120, 151, line, C_YELLOW, -1, 1);
    }
    if ((st >> 3) & 1) {
        text_o(6, 64, "}", C_YELLOW, C_BLACK, 2);
        text_o(222, 64, "~", C_YELLOW, C_BLACK, 2);
    }
}

// ------------------------------------------------------------------ intro dialog
static int intro_ch;
static void draw_intro(void) {
    int h = intro_ch < HOST_COUNT ? intro_ch : HOST_BLORPO;
    set_stripes(h);
    bg_pattern(PAT_DIAG, C_ST0, C_ST1, 20, (st) % 40, 0);
    host_draw(h, 120, 62, intro_ch == CH_MELTDOWN ? 3 : ((st >> 5) & 1), st);
    rect_o(6, 104, 228, 52, C_WHITE);
    fill_rect(6, 96, 90, 10, C_BLACK);
    text(10, 98, intro_ch == CH_MELTDOWN ? "BLORPO" : HOST_NAME[h], C_YELLOW, 1);
    const char *s = INTRO[intro_ch];
    static char buf[200];
    int n = st / 1;
    int i = 0;
    while (s[i] && i < n && i < 199) { buf[i] = s[i]; i++; }
    buf[i] = 0;
    text(10, 108, buf, C_BLACK, 1);
    if (!s[i] && ((st >> 4) & 1)) text_o(220, 146, "A", C_RED, C_BLACK, 1);
}

// ------------------------------------------------------------------ practice
static void draw_practice(void) {
    bg_dots(C_NAVY, C_DPURPLE, 24, 6, st & 63, (st >> 1) & 63);
    text_c(120, 4, "PRACTICE ROOM", C_YELLOW, C_BLACK, 2);
    rect_o(6, 24, 150, 130, C_WHITE);
    char buf[32], nb[8];
    for (int r = 0; r < 12; r++) {
        int gi = prac_top + r;
        if (gi >= GAME_COUNT) break;
        int y = 27 + r * 10;
        int seen = (g_save.seen >> gi) & 1;
        if (gi == prac_sel) fill_rect(6, y - 1, 150, 10, C_YELLOW);
        const char *nm = seen ? GAMES[gi]->name : "? ? ? ? ?";
        itoa_s(gi + 1, nb);
        int i = 0;
        if (gi + 1 < 10) buf[i++] = '0';
        for (char *p = nb; *p; p++) buf[i++] = *p;
        buf[i++] = ' ';
        for (const char *p = nm; *p && i < 30; p++) buf[i++] = *p;
        buf[i] = 0;
        text(10, y, buf, gi >= MICRO_COUNT ? C_DRED : C_BLACK, 1);
    }
    // side panel
    int seen = (g_save.seen >> prac_sel) & 1;
    const Micro *g = GAMES[prac_sel];
    rect_o(164, 24, 70, 130, C_LEMON);
    if (seen) {
        host_draw(g->host, 199, 66, (st >> 5) & 1, st);
        text_c(199, 96, g->cmd, C_BLACK, -1, 1);
        text_c(199, 110, "BEST", C_DGRAY, -1, 1);
        text_c(199, 120, itoa_s(g_save.best_game[prac_sel], nb), C_BLACK, -1, 1);
    } else {
        text_c(199, 60, "NOT SEEN", C_DGRAY, -1, 1);
        text_c(199, 72, "YET!", C_DGRAY, -1, 1);
    }
    buf[0] = '}'; buf[1] = ' '; buf[2] = 'L'; buf[3] = 'V'; buf[4] = ' ';
    buf[5] = '1' + prac_lvl; buf[6] = ' '; buf[7] = '~'; buf[8] = 0;
    text_c(199, 138, buf, C_RED, -1, 1);
}

// ------------------------------------------------------------------ result
static void draw_result(void) {
    char nb[12];
    int win = R.done > 0;
    int h = R.kind == RUN_STORY ? R.stage : R.host;
    if (win) {
        bg_rays(120, 90, C_GOLD, C_YELLOW, 18, st);
        confetti(st, 40);
    } else {
        bg_pattern(PAT_DIAG, C_NIGHT, C_NAVY, 12, (st >> 1) & 23, 0);
    }
    host_draw(h, 64, 92, win ? 1 : 2, st);
    const char *title = win ? (R.kind == RUN_STORY ? "STAGE CLEAR!" : "NICE RUN!") : "GAME OVER";
    text_c(120, 8, title, win ? C_WHITE : C_RED, C_BLACK, 3);
    rect_o(130, 46, 100, 70, C_WHITE);
    text_c(180, 50, "SCORE", C_DGRAY, -1, 1);
    text_c(180, 62, itoa_s(R.score, nb), C_BLACK, -1, 4);
    text_c(180, 96, "BEST", C_DGRAY, -1, 1);
    int best = R.kind == RUN_PRACTICE ? g_save.best_game[R.stage] : g_save.best[R.kind == RUN_STORY ? R.stage : 5];
    text_c(180, 106, itoa_s(best, nb), C_BLACK, -1, 1);
    if (R.newbest && ((st >> 3) & 1)) text_c(180, 122, "NEW RECORD!", C_RB0 + ((st >> 2) & 7), C_BLACK, 1);
    if (R.unlocked_now) {
        rect_o(8, 134, 224, 22, C_NAVY);
        const char *nm = R.unlocked_now < HOST_COUNT ? HOST_NAME[R.unlocked_now] : "MELTDOWN MODE";
        text_c(120, 136, "NEW CHANNEL UNLOCKED:", C_LIME, -1, 1);
        text_c(120, 146, nm, C_YELLOW, -1, 1);
    } else if (st > 60 && ((st >> 4) & 1)) text_c(120, 146, "PRESS A", C_WHITE, C_BLACK, 1);
}

// ------------------------------------------------------------------ frame
static u32 last_vbl;
int main(void);

// One pass of game logic and drawing into the back buffer.
static void frame_logic(void) {
    // advance by however many frames really passed, so heavy scenes never slow the game down
    u32 now = g_vblanks;
    frames = (int)(now - last_vbl);
    last_vbl = now;
    if (frames < 1) frames = 1;
    if (frames > 4) frames = 4;
    REG_IME = 0;
    f_hit = g_keyhits;
    g_keyhits = 0;
    REG_IME = 1;
    f_held = (~REG_KEYINPUT) & KEY_ANY;
    f_hit |= 0;
    g_frame += frames;
    st += frames;
    prof_start();

    switch (scene) {
    case SC_TITLE:
        music();
        gfx_clear(C_BLACK);
        draw_title();
        if (f_hit & (KEY_START | KEY_A)) {
            rnd_seed(g_frame * 2654435761u + REG_VCOUNT);
            sfx(SFX_SELECT);
            go(SC_MENU);
            snd_play(&SONG_MENU);
        }
        break;
    case SC_MENU:
        music();
        if (menu_static > 0) menu_static -= frames;
        if (f_hit & (KEY_RIGHT | KEY_R)) { menu_ch = (menu_ch + 1) % CH_COUNT; menu_static = 8; sfx(SFX_SCRATCH); }
        if (f_hit & (KEY_LEFT | KEY_L)) { menu_ch = (menu_ch + CH_COUNT - 1) % CH_COUNT; menu_static = 8; sfx(SFX_SCRATCH); }
        if (f_hit & KEY_B) { go(SC_TITLE); snd_play(&SONG_TITLE); sfx(SFX_BACK); }
        else if (f_hit & (KEY_A | KEY_START)) {
            if (ch_locked(menu_ch)) sfx(SFX_BUZZ);
            else if (menu_ch == CH_PRACTICE) { sfx(SFX_SELECT); go(SC_PRACTICE); }
            else { sfx(SFX_SELECT); intro_ch = menu_ch; go(SC_INTRO); }
        }
        draw_menu();
        break;
    case SC_INTRO: {
        music();
        const char *s = INTRO[intro_ch];
        int len = 0;
        while (s[len]) len++;
        if ((st & 4) && st < len && (g_frame & 3) < (u32)frames) sfx(SFX_BLIP);
        if (f_hit & KEY_B) { go(SC_MENU); sfx(SFX_BACK); break; }
        if (f_hit & (KEY_A | KEY_START)) {
            if (st < len) st = len;
            else {
                sfx(SFX_SELECT);
                if (intro_ch == CH_MELTDOWN) run_start(RUN_MELTDOWN, 5);
                else run_start(RUN_STORY, intro_ch);
                break;
            }
        }
        draw_intro();
        break;
    }
    case SC_PRACTICE:
        music();
        if (f_hit & KEY_UP) { prac_sel = (prac_sel + GAME_COUNT - 1) % GAME_COUNT; sfx(SFX_BLIP); }
        if (f_hit & KEY_DOWN) { prac_sel = (prac_sel + 1) % GAME_COUNT; sfx(SFX_BLIP); }
        if (f_hit & (KEY_LEFT | KEY_L)) { prac_lvl = (prac_lvl + 2) % 3; sfx(SFX_BLIP); }
        if (f_hit & (KEY_RIGHT | KEY_R)) { prac_lvl = (prac_lvl + 1) % 3; sfx(SFX_BLIP); }
        if (prac_sel < prac_top) prac_top = prac_sel;
        if (prac_sel >= prac_top + 12) prac_top = prac_sel - 11;
        if (f_hit & KEY_B) { go(SC_MENU); sfx(SFX_BACK); break; }
        if (f_hit & (KEY_A | KEY_START)) {
            if ((g_save.seen >> prac_sel) & 1) { sfx(SFX_SELECT); run_start(RUN_PRACTICE, prac_sel); break; }
            sfx(SFX_BUZZ);
        }
        draw_practice();
        break;
    case SC_RUN: {
        if (f_hit & KEY_START) { paused = !paused; sfx(SFX_BLIP); if (paused) { REG_SND2CNT = 0; REG_SND3CNT = 0; } }
        if (paused) {
            if (f_hit & KEY_A) paused = 0;
            if (f_hit & KEY_B) { paused = 0; snd_play(&SONG_MENU); go(SC_MENU); break; }
            draw_run();
            break;
        }
        int speed = is_boss_now() ? 256 : SPEEDS[R.speed];
        if (R.phase == PH_ANNOUNCE && R.ann == ANN_BOSS) speed = 256;
        spd_acc += speed * frames;
        int first = 1;
        while (spd_acc >= 256 && scene == SC_RUN) {
            spd_acc -= 256;
            k_held = f_held;
            k_hit = first ? f_hit : 0;
            first = 0;
            run_step();
        }
        if (scene == SC_RUN) draw_run();
        else draw_result();
        break;
    }
    case SC_RESULT:
        music();
        if (st > 50 && (f_hit & (KEY_A | KEY_START))) {
            sfx(SFX_SELECT);
            snd_play(&SONG_MENU);
            if (R.unlocked_now) menu_ch = R.unlocked_now;
            go(R.kind == RUN_PRACTICE ? SC_PRACTICE : SC_MENU);
            break;
        }
        draw_result();
        break;
    }
    g_prof[0] = prof_read();
    // Frame pacing: a scene that overruns a frame is held at a steady 30 fps (instead of
    // stuttering between 60 and 30) until it has stayed comfortably cheap for a while.
    if (g_prof[0] > 262000) { pace = 2; pace_hold = 40; }
    else if (pace == 2 && g_prof[0] < 215000 && --pace_hold <= 0) pace = 1;
#ifdef DEBUG_LAG
    {
        u32 d = (u32)frames;
        if (d > dbg_lag) dbg_lag = d;
        if (++dbg_last >= 30) { dbg_show = dbg_lag; dbg_lag = 0; dbg_last = 0; }
        char b[4] = {(char)('0' + (dbg_show > 9 ? 9 : dbg_show)), 0};
        fill_rect(232, 0, 8, 9, dbg_show > 1 ? C_RED : C_DGREEN);
        text(233, 1, b, C_WHITE, 1);
    }
#endif
    pal_cycle_rainbow();
}

// Runs once the frame's vblank(s) have passed: show the new picture, advance the music.
static void frame_end(void) {
    gfx_flip();
    for (int i = 0; i < frames; i++) snd_frame();
}

#ifdef WEB
u8 g_io[0x400] __attribute__((aligned(4)));
u16 g_vram[0xA000];
u16 g_pal[256];
u8 g_sram[0x8000];
__attribute__((export_name("web_io"))) u8 *web_io(void) { return g_io; }
__attribute__((export_name("web_vram"))) u16 *web_vram(void) { return g_vram; }
__attribute__((export_name("web_pal"))) u16 *web_pal(void) { return g_pal; }
__attribute__((export_name("web_sram"))) u8 *web_sram(void) { return g_sram; }
__attribute__((export_name("web_init"))) void web_init(void) { main(); }

// Called by the page once per 1/60 s with the buttons held (KEY_* bits): does what the
// vblank interrupt and the end of the main loop do on the console.
__attribute__((export_name("web_vblank"))) void web_vblank(u32 keys) {
    keys &= KEY_ANY;
    REG_KEYINPUT = (u16)(~keys & KEY_ANY);
    g_vblanks++;
    g_keyhits |= keys & ~g_keycur;
    g_keycur = keys;
    if ((int)(g_vblanks - last_vbl) >= pace) {
        frame_end();
        frame_logic();
    }
}
#endif

// ------------------------------------------------------------------ main
int main(void) {
    REG_WAITCNT = 0x4317;
    gfx_init();
    snd_init();
    save_load();
    REG_DISPSTAT = 0x0008;
    REG_IE = 0x0001;
    REG_IME = 1;
    go(SC_TITLE);
    snd_play(&SONG_TITLE);
#ifdef DEBUG_BENCH
    {
        static volatile u32 g_bench[16] __attribute__((used));
        u32 a;
#define BENCH(i, code) do { prof_start(); a = prof_read(); code; g_bench[i] = prof_read() - a; } while (0)
        BENCH(0, gfx_clear(3));
        BENCH(1, bg_pattern(PAT_VSTRIPE, 3, 4, 12, 0, 0));
        BENCH(2, bg_pattern(PAT_DIAG, 3, 4, 12, 0, 0));
        BENCH(3, blob(120, 182, 122, 66, 5));
        BENCH(4, text_c(120, 10, "HIT A AND B ON THE BEAT!", 3, 0, 1));
        BENCH(5, bg_rays(150, 60, 3, 4, 14, 0));
        BENCH(6, for (int i = 0; i < 6; i++) { blob(20 + i * 30, 118, 8, 14, 5); googly(20 + i * 30, 110, 3, 0, 0); });
        BENCH(7, text_c(120, 40, "SWAT!", 3, 0, 4));
        BENCH(8, fill_rect(0, 0, 240, 160, 5));
        BENCH(9, bg_rays(120, 150, 3, 4, 20, 0));
        BENCH(10, for (int i = 0; i < 100; i++) hspan(10, 19, i, 3));
        BENCH(11, for (int i = 0; i < 100; i++) hspan(10, 209, i, 3));
        BENCH(12, fill_tri(10, 10, 200, 40, 60, 150, 6));
        BENCH(13, rect_o(16, 10, 56, 42, 7));
        BENCH(10, host_draw(0, 120, 100, 0, 0));
        BENCH(11, host_draw(1, 120, 100, 0, 0));
        BENCH(12, host_draw(2, 120, 100, 0, 0));
        BENCH(13, host_draw(3, 120, 100, 0, 0));
        BENCH(14, host_draw(4, 120, 100, 0, 0));
        BENCH(15, draw_title());
        for (;;) vblank_wait();
    }
#endif

    last_vbl = g_vblanks;
#ifdef WEB
    frame_logic();   // the page calls web_vblank() 60 times a second from here on
    return 0;
#else
    for (;;) {
        frame_logic();
        do vblank_wait(); while ((int)(g_vblanks - last_vbl) < pace);
        frame_end();
    }
#endif
}
