#ifndef GAME_H
#define GAME_H
#include "gba.h"
#include "gfx.h"
#include "snd.h"

// ---- controls hint flags ----
#define CT_A    1
#define CT_DPAD 2
#define CT_LR   4
#define CT_HOLD 8
#define CT_NONE 16

// ---- micro flags ----
#define MF_SURVIVE 1   // win if the timer runs out without failing
#define MF_BOSS    2   // boss stage: no timer, ends when resolved
#define MF_NOMUSIC 4   // the micro drives its own music/sfx

enum { HOST_BLORPO, HOST_GRANNY, HOST_TOAST, HOST_NOODLE, HOST_SOCKS, HOST_COUNT };

typedef struct {
    const char *cmd;   // the shouted command, e.g. "SWAT!"
    const char *name;  // gallery name
    u8 host;
    u8 ctrl;
    u8 beats;          // length in beats (8 = standard)
    u8 flags;
    void (*init)(void);
    void (*update)(void);
    void (*draw)(void);
} Micro;

// ---- per-micro runtime state (set by the framework) ----
extern int m_t;        // steps since the micro started
extern int m_len;      // total steps
extern int m_diff;     // 0..2
extern int m_result;   // 0 = pending, 1 = won, -1 = lost
extern int m_rest;     // step at which result was decided
extern u16 k_held, k_hit;

static inline int HIT(int k) { return (k_hit & k) != 0; }
static inline int HELD(int k) { return (k_held & k) != 0; }
void micro_win(void);
void micro_lose(void);

// ---- utilities ----
u32 rnd32(void);
int rnd(int n);                 // 0..n-1
int rrange(int a, int b);       // a..b inclusive
void rnd_seed(u32 s);
int beat_steps(void);           // steps per beat (30)

// ---- registry ----
#define MICRO_COUNT 20
#define BOSS_COUNT 5
#define GAME_COUNT (MICRO_COUNT + BOSS_COUNT)
extern const Micro *const GAMES[GAME_COUNT];   // micros 0..19, bosses 20..24

// ---- hosts ----
extern const char *const HOST_NAME[HOST_COUNT];
void host_draw(int host, int x, int y, int mood, int t);   // mood: 0 idle 1 happy 2 sad 3 fired up
u8 host_color(int host);
u8 host_color2(int host);

// ---- save ----
typedef struct {
    u32 magic;
    u8 unlocked;            // number of channels unlocked (1..6)
    u8 cleared;             // bitmask of cleared stages
    u16 best[8];            // best score per stage (0..4 hosts, 5 meltdown)
    u32 seen;               // bitmask of games seen (for practice)
    u8 best_game[GAME_COUNT];
    u8 sum;
} Save;
extern Save g_save;
void save_load(void);
void save_write(void);

#endif
