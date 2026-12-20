#ifndef SND_H
#define SND_H
#include "gba.h"
#include "assets.h"

enum {
    SFX_BLIP, SFX_SELECT, SFX_BACK, SFX_COIN, SFX_BUZZ, SFX_HIT, SFX_POP, SFX_BOING,
    SFX_JUMP, SFX_FALL, SFX_ZAP, SFX_SPLAT, SFX_BOOM, SFX_TICK, SFX_PUMP, SFX_SHOOT,
    SFX_CHOMP, SFX_CLAP, SFX_CROAK, SFX_HURT, SFX_WHOOSH, SFX_DING, SFX_SCRATCH, SFX_COUNT
};

void snd_init(void);
void snd_play(const Song *s);
void snd_stop(void);
void snd_step(void);      // advance music by one game step
void snd_frame(void);     // advance sound effects by one frame
int  snd_playing(void);   // non-looping song still running?
u32  snd_ticks(void);     // ticks (1/32 notes) elapsed since song start
void sfx(int id);
#endif
