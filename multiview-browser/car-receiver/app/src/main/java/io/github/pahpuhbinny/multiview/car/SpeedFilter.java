package io.github.pahpuhbinny.multiview.car;

/**
 * Turns a stream of GPS speed readings into "parked" or "moving", with some patience so one
 * noisy reading doesn't flip it. Plain Java so it can be tested without a car.
 *
 * Safety first: it takes only two readings above walking pace to say MOVING (and one, once it
 * already says MOVING), but three slow readings in a row to say PARKED, and it never forgets
 * MOVING just because the GPS went quiet.
 */
final class SpeedFilter {

    static final int UNKNOWN = 0;
    static final int PARKED = 1;
    static final int MOVING = 2;

    /** About 5 km/h. */
    static final float MOVING_SPEED = 1.4f;
    static final int FAST_READINGS = 2;
    static final int SLOW_READINGS = 3;
    /** After this long without a reading, "parked" is no longer something we know. */
    static final long STALE_MS = 60 * 1000;

    private int state = UNKNOWN;
    private int fast;
    private int slow;
    private long lastReadingAt;

    /** Feeds in a reading (metres per second) taken at [nowMs]. Returns the new state. */
    int onSpeed(float metersPerSecond, long nowMs) {
        lastReadingAt = nowMs;
        if (metersPerSecond >= MOVING_SPEED) {
            slow = 0;
            fast++;
            if (fast >= FAST_READINGS || state == MOVING) state = MOVING;
        } else {
            fast = 0;
            slow++;
            if (slow >= SLOW_READINGS) state = PARKED;
        }
        return state;
    }

    /** The state as of [nowMs]. */
    int state(long nowMs) {
        if (state == PARKED && nowMs - lastReadingAt > STALE_MS) return UNKNOWN;
        return state;
    }
}
