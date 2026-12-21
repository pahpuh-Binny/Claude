// Plays the ABDUCT boss (Cow-Napper 3000) with a human-like bot, natively, on the game's own update code.
// usage: sim_abduct [REACT_STEPS] [TRIALS]   REACT_STEPS: how long a tomato flies before the bot reacts to it
#include <stdio.h>
#include <stdlib.h>
#include "m_blorpo.c"

extern u16 k_held, k_hit;
static int age[NTOM];

static int bot(int react, int *lifting) {
    int ux = ab_x >> 8, keys = 0, dodge = 0, nthreat = 0, threat[NTOM];
    for (int i = 0; i < NTOM; i++) age[i] = tm_on[i] ? age[i] + 1 : 0;
    // threats: rising tomatoes the player has had time to notice, predicted to cross the saucer
    for (int i = 0; i < NTOM; i++) if (tm_on[i] && age[i] >= react) {
        // where the tomato will be while it is at saucer height: that stretch (plus the saucer's half-width) is unsafe
        int x = tm_x[i], y = tm_y[i], vy = tm_vy[i], lo = 9999, hi = -9999;
        for (int t = 0; t < 200 && vy < 0; t++) {
            vy += AB_GRAV; x += tm_vx[i]; y += vy;
            if (iabs((y >> 8) - AB_UFO_Y) < 8) { if ((x >> 8) < lo) lo = x >> 8; if ((x >> 8) > hi) hi = x >> 8; }
        }
        if (lo > hi) continue;
        lo -= 24; hi += 24;
        threat[nthreat++] = (lo + hi) / 2;
        if (ux > lo && ux < hi) {
            int left_ok = lo > 18, right_ok = hi < 222;
            dodge = (ux - lo < hi - ux && left_ok) || !right_ok ? -1 : 1;
        }
    }
    int lift = -1;
    for (int i = 0; i < NCOW; i++) if (cw_st[i] == 2) lift = i;
    *lifting = lift >= 0;
    if (lift >= 0) keys |= KEY_A;
    else {
        int best = -1, bd = 999;
        for (int i = 0; i < NCOW; i++) if (cw_st[i] == 1) {
            int cx = cw_x[i] >> 8;
            if (cx < 10 || cx > 230) continue;
            if (iabs(cx - ux) < bd) { bd = iabs(cx - ux); best = i; }
        }
        if (best >= 0) {
            int cx = cw_x[best] >> 8;
            int dir = cx > ux + 4 ? 1 : cx < ux - 4 ? -1 : 0;
            // don't fly into a tomato's path to get there
            for (int j = 0; j < nthreat; j++)
                if (dir && (threat[j] - ux) * dir > 0 && iabs(threat[j] - ux) < iabs(cx - ux) + 30) dir = 0;
            if (dir > 0) keys |= KEY_RIGHT; else if (dir < 0) keys |= KEY_LEFT;
            if (bd < 10 && !dodge) keys |= KEY_A;
        }
    }
    if (dodge) { keys &= ~(KEY_LEFT | KEY_RIGHT); keys |= dodge > 0 ? KEY_RIGHT : KEY_LEFT; }
    return keys;
}

int main(int argc, char **argv) {
    int react = argc > 1 ? atoi(argv[1]) : 15, trials = argc > 2 ? atoi(argv[2]) : 300;
    for (int d = 0; d < 3; d++) {
        int wins = 0, cows = 0, hits = 0, timeouts = 0; long steps = 0;
        for (int tr = 0; tr < trials; tr++) {
            rnd_seed(1234 + tr * 7919 + d);
            m_diff = d; m_result = 0; m_t = 0;
            for (int i = 0; i < NTOM; i++) age[i] = 0;
            abduct_init();
            u16 prev = 0;
            while (!m_result && m_t < 60 * 60) {
                int lifting;
                u16 k = (u16)bot(react, &lifting);
                k_held = k; k_hit = k & ~prev; prev = k;
                abduct_update();
                m_t++;
            }
            wins += m_result > 0; cows += ab_got; hits += 3 - ab_hp; timeouts += m_result < 0 && ab_hp > 0; steps += m_t;
        }
        printf("level %d react %2d: win %3d%%  cows/run %.1f (need %d)  hits/run %.2f  timeouts %d  avg %.1fs\n", d + 1, react,
               wins * 100 / trials, (double)cows / trials, ab_need, (double)hits / trials, timeouts, steps / 60.0 / trials);
    }
    return 0;
}
