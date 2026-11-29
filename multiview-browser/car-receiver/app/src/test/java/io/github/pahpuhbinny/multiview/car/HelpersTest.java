package io.github.pahpuhbinny.multiview.car;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class HelpersTest {

    @Test
    public void timeFormatting() {
        assertEquals("0:00", Ui.time(0));
        assertEquals("0:00", Ui.time(-5));
        assertEquals("0:09", Ui.time(9_999));
        assertEquals("1:05", Ui.time(65_000));
        assertEquals("59:59", Ui.time(3_599_000));
        assertEquals("1:00:00", Ui.time(3_600_000));
        assertEquals("2:03:04", Ui.time(7_384_000));
    }

    @Test
    public void errorsAreExplainedInPlainWords() {
        assertTrue(PlayerScreen.describe(1, -1004).contains("read the video from the phone"));
        assertTrue(PlayerScreen.describe(1, -1010).contains("format"));
        assertTrue(PlayerScreen.describe(1, -1007).contains("H.264"));
        assertTrue(PlayerScreen.describe(1, -110).contains("too long"));
        assertTrue(PlayerScreen.describe(100, 0).contains("stopped working"));
        assertTrue(PlayerScreen.describe(7, 9).contains("7/9"));
    }
}
