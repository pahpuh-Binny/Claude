// Plays the RACE boss (Granny Derby) with a bot that alternates LEFT/RIGHT at a steady rate and jumps cones.
// usage: sim_race [TAPS_PER_SECOND] [PERCENT_OF_JUMPS_FUMBLED]
#include <stdio.h>
#include <stdlib.h>
#include "m_granny.c"
extern u16 k_held, k_hit;
int main(int argc, char **argv) {
    double rate = argc > 1 ? atof(argv[1]) : 6;      // alternating taps per second
    int miss = argc > 2 ? atoi(argv[2]) : 10;          // % of cones jumped too late
    int trials = 300;
    for (int d = 0; d < 3; d++) {
        int wins = 0, falls = 0; long tt = 0;
        for (int tr = 0; tr < trials; tr++) {
            rnd_seed(99 + tr * 7919 + d); m_diff = d; m_result = 0; m_t = 0;
            race_init();
            double acc = 0; int side = 0, jumped_for = -1, late_for[NOBS];
            srand(tr * 31 + d);
            for (int i = 0; i < NOBS; i++) late_for[i] = (rand() % 100) < miss ? 22 + rand() % 12 : 0;   // fumbled: jumps too late
            while (!m_result && m_t < 60 * 60) {
                u16 k = 0;
                acc += rate / 60.0;
                if (acc >= 1) { acc -= 1; side ^= 1; k |= side ? KEY_LEFT : KEY_RIGHT; }
                int px = rc_px >> 8, sp = rc_pv;
                for (int i = 0; i < NOBS; i++) if (rc_obs[i] > px && i != jumped_for) {
                    int lead = (sp * 12 >> 8) + 4;                   // jump ~12 steps before reaching it
                    int late = late_for[i];
                    if (rc_obs[i] - px <= lead - late) { k |= KEY_A; jumped_for = i; }
                    break;
                }
                k_held = k; k_hit = k;
                int f0 = rc_fall;
                race_update(); m_t++;
                if (rc_fall && !f0) falls++;
            }
            wins += m_result > 0; tt += m_t;
        }
        printf("level %d taps/s %.1f fumbled %2d%%: win %3d%%  falls/run %.1f\n", d + 1, rate, miss, wins * 100 / trials, (double)falls / trials);
    }
}
