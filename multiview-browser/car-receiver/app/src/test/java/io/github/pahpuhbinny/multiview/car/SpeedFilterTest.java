package io.github.pahpuhbinny.multiview.car;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class SpeedFilterTest {

    private static final float SLOW = 0.2f;
    private static final float FAST = 8.0f; // about 29 km/h

    @Test
    public void startsNotKnowingAnything() {
        assertEquals(SpeedFilter.UNKNOWN, new SpeedFilter().state(0));
    }

    @Test
    public void saysMovingAfterTwoFastReadings() {
        SpeedFilter f = new SpeedFilter();
        assertEquals(SpeedFilter.UNKNOWN, f.onSpeed(FAST, 1000));
        assertEquals(SpeedFilter.MOVING, f.onSpeed(FAST, 2000));
    }

    @Test
    public void oneNoisyFastReadingIsNotEnough() {
        SpeedFilter f = new SpeedFilter();
        f.onSpeed(SLOW, 1000);
        f.onSpeed(SLOW, 2000);
        f.onSpeed(SLOW, 3000);
        assertEquals(SpeedFilter.PARKED, f.state(3000));
        assertEquals("one spike", SpeedFilter.PARKED, f.onSpeed(FAST, 4000));
        assertEquals(SpeedFilter.PARKED, f.onSpeed(SLOW, 5000));
        assertEquals("a spike, then slow, then a spike again isn't two in a row", SpeedFilter.PARKED, f.onSpeed(FAST, 6000));
    }

    @Test
    public void needsThreeSlowReadingsToSayParked() {
        SpeedFilter f = new SpeedFilter();
        f.onSpeed(FAST, 1000);
        f.onSpeed(FAST, 2000);
        assertEquals(SpeedFilter.MOVING, f.state(2000));
        assertEquals(SpeedFilter.MOVING, f.onSpeed(SLOW, 3000));
        assertEquals(SpeedFilter.MOVING, f.onSpeed(SLOW, 4000));
        assertEquals(SpeedFilter.PARKED, f.onSpeed(SLOW, 5000));
    }

    @Test
    public void onceMovingASingleFastReadingKeepsItMoving() {
        SpeedFilter f = new SpeedFilter();
        f.onSpeed(FAST, 1000);
        f.onSpeed(FAST, 2000);
        f.onSpeed(SLOW, 3000);
        f.onSpeed(SLOW, 4000);
        assertEquals("two slow readings are not yet parked", SpeedFilter.MOVING, f.state(4000));
        assertEquals(SpeedFilter.MOVING, f.onSpeed(FAST, 5000));
        // ...and the slow count starts over.
        assertEquals(SpeedFilter.MOVING, f.onSpeed(SLOW, 6000));
        assertEquals(SpeedFilter.MOVING, f.onSpeed(SLOW, 7000));
        assertEquals(SpeedFilter.PARKED, f.onSpeed(SLOW, 8000));
    }

    @Test
    public void walkingPaceCountsAsMovingAndJustUnderDoesNot() {
        SpeedFilter f = new SpeedFilter();
        f.onSpeed(SpeedFilter.MOVING_SPEED, 1000);
        assertEquals(SpeedFilter.MOVING, f.onSpeed(SpeedFilter.MOVING_SPEED, 2000));
        SpeedFilter g = new SpeedFilter();
        for (int i = 1; i <= 3; i++) g.onSpeed(SpeedFilter.MOVING_SPEED - 0.01f, i * 1000);
        assertEquals(SpeedFilter.PARKED, g.state(3000));
    }

    @Test
    public void parkedIsForgottenWhenTheGpsGoesQuietButMovingNever() {
        SpeedFilter p = new SpeedFilter();
        p.onSpeed(SLOW, 1000);
        p.onSpeed(SLOW, 2000);
        p.onSpeed(SLOW, 3000);
        assertEquals(SpeedFilter.PARKED, p.state(3000 + SpeedFilter.STALE_MS));
        assertEquals(SpeedFilter.UNKNOWN, p.state(3000 + SpeedFilter.STALE_MS + 1));

        SpeedFilter m = new SpeedFilter();
        m.onSpeed(FAST, 1000);
        m.onSpeed(FAST, 2000);
        assertEquals("a dead GPS can't make a moving car look parked", SpeedFilter.MOVING, m.state(2000 + 10 * SpeedFilter.STALE_MS));
    }

    @Test
    public void aFreshSlowStreakAfterAGapBringsParkedBack() {
        SpeedFilter f = new SpeedFilter();
        f.onSpeed(SLOW, 1000);
        f.onSpeed(SLOW, 2000);
        f.onSpeed(SLOW, 3000);
        long later = 3000 + 5 * SpeedFilter.STALE_MS;
        assertEquals(SpeedFilter.UNKNOWN, f.state(later));
        f.onSpeed(SLOW, later);
        assertEquals(SpeedFilter.PARKED, f.state(later));
    }
}
