#include "snd.h"

typedef struct {
    const u8 *start, *pos;
    u8 left, gate, vol, duty, env, active;
} Track;

static const Song *cur;
static Track trk[4];
static int acc;
static u32 ticks;
static int sfx_ch1, sfx_ch4;          // frames remaining where sfx owns the channel
static const u8 *sfx_seq;
static int sfx_wait;

static const u8 WAVE_BASS[16] = {
    0x01, 0x23, 0x45, 0x67, 0x89, 0xAB, 0xCD, 0xEF, 0xFE, 0xDC, 0xBA, 0x98, 0x88, 0x88, 0x44, 0x20
};

void snd_init(void) {
    REG_SNDSTAT = 0x0080;
    REG_SNDDMGCNT = 0xFF77;
    REG_SNDDSCNT = 0x0002;
    REG_SND1SWEEP = 0x0008;
    REG_SND3SEL = 0x0040;
    for (int i = 0; i < 4; i++) {
        WAVE_RAM[i] = WAVE_BASS[i * 4] | (WAVE_BASS[i * 4 + 1] << 8) | (WAVE_BASS[i * 4 + 2] << 16) |
                      (WAVE_BASS[i * 4 + 3] << 24);
    }
    REG_SND3SEL = 0x0080;
    REG_SND3CNT = 0;
}

void snd_stop(void) {
    cur = 0;
    for (int i = 0; i < 4; i++) trk[i].active = 0;
    REG_SND2CNT = 0;
    REG_SND2FREQ = 0x8000;
    REG_SND3CNT = 0;
    if (!sfx_ch1) { REG_SND1CNT = 0; REG_SND1FREQ = 0x8000; }
    if (!sfx_ch4) { REG_SND4CNT = 0; REG_SND4FREQ = 0x8000; }
}

void snd_play(const Song *s) {
    snd_stop();
    cur = s;
    acc = 0;
    ticks = 0;
    for (int i = 0; i < 4; i++) {
        Track *t = &trk[i];
        t->start = t->pos = s->trk[i];
        t->left = 0;
        t->gate = 0;
        t->vol = 12;
        t->duty = 2;
        t->env = 2;
        t->active = s->trk[i] != 0;
    }
}

int snd_playing(void) {
    if (!cur) return 0;
    for (int i = 0; i < 4; i++) if (trk[i].active) return 1;
    return 0;
}

u32 snd_ticks(void) { return ticks; }

static void drum(int n) {
    if (sfx_ch4) return;
    switch (n) {
    case 1: REG_SND4CNT = 0xF100; REG_SND4FREQ = 0x8000 | (6 << 4) | 4; break;  // kick
    case 2: REG_SND4CNT = 0xD200; REG_SND4FREQ = 0x8000 | (2 << 4) | 2; break;  // snare
    case 3: REG_SND4CNT = 0x7100; REG_SND4FREQ = 0x8000 | (0 << 4) | 1 | 8; break; // hat
    case 4: REG_SND4CNT = 0xC500; REG_SND4FREQ = 0x8000 | (1 << 4) | 2; break;  // crash
    case 5: REG_SND4CNT = 0x8300; REG_SND4FREQ = 0x8000 | (0 << 4) | 2 | 8; break; // open hat
    case 6: REG_SND4CNT = 0xE200; REG_SND4FREQ = 0x8000 | (4 << 4) | 3 | 8; break; // tom
    }
}

static void note_on(int i, Track *t, int n) {
    u16 ctl = (t->vol << 12) | (t->env << 8) | (t->duty << 6);
    switch (i) {
    case 0: REG_SND2CNT = ctl; REG_SND2FREQ = 0x8000 | NOTE_SQ[n]; break;
    case 1:
        if (sfx_ch1) break;
        REG_SND1SWEEP = 0x0008;
        REG_SND1CNT = ctl;
        REG_SND1FREQ = 0x8000 | NOTE_SQ[n];
        break;
    case 2: REG_SND3CNT = 0x2000; REG_SND3FREQ = 0x8000 | NOTE_WAVE[n]; break;
    case 3: drum(n); break;
    }
}

static void tick_track(int i) {
    Track *t = &trk[i];
    if (!t->active) return;
    if (t->left == 0) {
        for (;;) {
            u8 a = t->pos[0], b = t->pos[1];
            if (a == 0xFF) {
                if (cur->loop) { t->pos = t->start; continue; }
                t->active = 0;
                if (i == 2) REG_SND3CNT = 0;
                return;
            }
            t->pos += 2;
            if (a == 0xF0) { t->vol = b; continue; }
            if (a == 0xF1) { t->duty = b; continue; }
            if (a == 0xF2) { t->env = b; continue; }
            t->left = b;
            t->gate = (b * 3) >> 2;
            if (t->gate == 0) t->gate = 1;
            if (a) note_on(i, t, a);
            break;
        }
    }
    t->left--;
    if (i == 2 && t->left == (u8)(t->pos[-1] - t->gate)) REG_SND3CNT = 0;
}

void snd_step(void) {
    if (!cur) return;
    acc += 256;
    while (acc >= cur->tick) {
        acc -= cur->tick;
        ticks++;
        for (int i = 0; i < 4; i++) tick_track(i);
    }
}

// ---- sound effects -------------------------------------------------------
// sequence of steps: ch, frames, then 3 u16 regs (little-endian bytes)
// ch1: sweep, ctl (duty/env), freq   ch4: unused, ctl (env), freq
#define S1(fr, sw, ctl, fq) 1, fr, (sw) & 255, (sw) >> 8, (ctl) & 255, (ctl) >> 8, (fq) & 255, (fq) >> 8
#define S4(fr, ctl, fq) 4, fr, 0, 0, (ctl) & 255, (ctl) >> 8, (fq) & 255, (fq) >> 8
#define END 0

static const u8 SX_BLIP[]   = { S1(4, 0x08, 0xA180, 0x8000 | 1899), END };
static const u8 SX_SELECT[] = { S1(4, 0x08, 0xB180, 0x8000 | 1798), S1(8, 0x08, 0xB280, 0x8000 | 1888), END };
static const u8 SX_BACK[]   = { S1(4, 0x08, 0xB180, 0x8000 | 1798), S1(8, 0x08, 0xB280, 0x8000 | 1650), END };
static const u8 SX_COIN[]   = { S1(4, 0x08, 0xC180, 0x8000 | 1923), S1(12, 0x08, 0xC380, 0x8000 | 1959), END };
static const u8 SX_BUZZ[]   = { S1(14, 0x08, 0xC3C0, 0x8000 | 1046), S1(14, 0x08, 0xC3C0, 0x8000 | 984), END };
static const u8 SX_HIT[]    = { S4(8, 0xF200, 0x8000 | 0x41), END };
static const u8 SX_POP[]    = { S4(6, 0xF100, 0x8000 | 0x22), S1(6, 0x16, 0xA180, 0x8000 | 1700), END };
static const u8 SX_BOING[]  = { S1(18, 0x36, 0xC280, 0x8000 | 1300), END };
static const u8 SX_JUMP[]   = { S1(10, 0x25, 0xA180, 0x8000 | 1500), END };
static const u8 SX_FALL[]   = { S1(30, 0x7D, 0xB7C0, 0x8000 | 1900), END };
static const u8 SX_ZAP[]    = { S1(10, 0x1A, 0xD280, 0x8000 | 1950), END };
static const u8 SX_SPLAT[]  = { S4(14, 0xE300, 0x8000 | 0x53), END };
static const u8 SX_BOOM[]   = { S4(40, 0xF600, 0x8000 | 0x75), END };
static const u8 SX_TICK[]   = { S1(3, 0x08, 0x9180, 0x8000 | 1985), END };
static const u8 SX_PUMP[]   = { S4(6, 0x9100, 0x8000 | 0x34), S1(6, 0x15, 0x8180, 0x8000 | 1600), END };
static const u8 SX_SHOOT[]  = { S1(6, 0x1B, 0x9180, 0x8000 | 1900), END };
static const u8 SX_CHOMP[]  = { S4(5, 0xD100, 0x8000 | 0x45), S4(1, 0x0000, 0x8000), S4(6, 0xD100, 0x8000 | 0x55), END };
static const u8 SX_CLAP[]   = { S4(6, 0xD100, 0x8000 | 0x12), END };
static const u8 SX_CROAK[]  = { S1(5, 0x08, 0xC1C0, 0x8000 | 1200), S1(5, 0x08, 0xC1C0, 0x8000 | 1150), S1(6, 0x08, 0xC1C0, 0x8000 | 1250), END };
static const u8 SX_HURT[]   = { S1(16, 0x2F, 0xD2C0, 0x8000 | 1700), S4(10, 0xA200, 0x8000 | 0x33), END };
static const u8 SX_WHOOSH[] = { S4(16, 0x6600, 0x8000 | 0x10), END };
static const u8 SX_DING[]   = { S1(30, 0x08, 0xC480, 0x8000 | 1985), END };
static const u8 SX_SCRATCH[]= { S4(5, 0xB100, 0x8000 | 0x02), S4(7, 0xB100, 0x8000 | 0x13), END };

static const u8 *const SFX_TAB[SFX_COUNT] = {
    SX_BLIP, SX_SELECT, SX_BACK, SX_COIN, SX_BUZZ, SX_HIT, SX_POP, SX_BOING,
    SX_JUMP, SX_FALL, SX_ZAP, SX_SPLAT, SX_BOOM, SX_TICK, SX_PUMP, SX_SHOOT,
    SX_CHOMP, SX_CLAP, SX_CROAK, SX_HURT, SX_WHOOSH, SX_DING, SX_SCRATCH,
};

static void sfx_exec(void) {
    while (sfx_seq && sfx_wait == 0) {
        const u8 *p = sfx_seq;
        if (p[0] == END) { sfx_seq = 0; break; }
        u16 a = p[2] | (p[3] << 8), b = p[4] | (p[5] << 8), c = p[6] | (p[7] << 8);
        if (p[0] == 1) {
            REG_SND1SWEEP = a; REG_SND1CNT = b; REG_SND1FREQ = c;
            sfx_ch1 = p[1] + 2;
        } else {
            REG_SND4CNT = b; REG_SND4FREQ = c;
            sfx_ch4 = p[1] + 2;
        }
        sfx_wait = p[1];
        sfx_seq = p + 8;
    }
}

void sfx(int id) {
    if (id < 0 || id >= SFX_COUNT) return;
    sfx_seq = SFX_TAB[id];
    sfx_wait = 0;
    sfx_exec();
}

void snd_frame(void) {
    if (sfx_wait > 0) sfx_wait--;
    sfx_exec();
    if (sfx_ch1 > 0 && --sfx_ch1 == 0) REG_SND1SWEEP = 0x0008;
    if (sfx_ch4 > 0) sfx_ch4--;
}
