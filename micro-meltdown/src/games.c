// Registry of every game: 20 microgames, then the 5 boss games (one per host, in host order).
#include "game.h"

extern const Micro M_SWAT, M_BLOW, M_FEED, M_SNEAK, M_ABDUCT;
extern const Micro M_KICK, M_SHOOT, M_HURDLE, M_LIFT, M_RACE;
extern const Micro M_TOAST, M_LAND, M_SPOT, M_PLUG, M_BLAST;
extern const Micro M_CATCH, M_CHOP, M_FISH, M_BLOOM, M_MAZE;
extern const Micro M_CROAK, M_COPY, M_SPIN, M_GROOVE, M_DANCE;

const Micro *const GAMES[GAME_COUNT] = {
    &M_SWAT, &M_BLOW, &M_FEED, &M_SNEAK,
    &M_KICK, &M_SHOOT, &M_HURDLE, &M_LIFT,
    &M_TOAST, &M_LAND, &M_SPOT, &M_PLUG,
    &M_CATCH, &M_CHOP, &M_FISH, &M_BLOOM,
    &M_CROAK, &M_COPY, &M_SPIN, &M_GROOVE,
    &M_ABDUCT, &M_RACE, &M_BLAST, &M_MAZE, &M_DANCE,
};
