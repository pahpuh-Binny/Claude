package io.github.pahpuhbinny.multiview.car

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.InputStream
import java.security.SecureRandom

class CarShareTest {

    private class Item(id: String, private val sz: Long = 10, private val fail: Boolean = false) : CarItem(id, "T$id", "video/mp4", 1000, 640, 360) {
        override fun size(): Long = if (fail) throw java.io.IOException("offline") else sz
        override fun open(start: Long): InputStream = ByteArrayInputStream(ByteArray(0))
    }

    /** A random source that hands out a fixed list of numbers, so PINs and tokens are predictable. */
    private class Scripted(vararg numbers: Int) : SecureRandom() {
        private val list = numbers.toList()
        private var i = 0
        override fun nextInt(bound: Int): Int = list[i++ % list.size] % bound
        private var calls = 0
        // Different every time, so each token is different.
        override fun nextBytes(bytes: ByteArray) {
            calls++
            for (k in bytes.indices) bytes[k] = ((list[i++ % list.size] + calls * 37 + k * 11) and 0xff).toByte()
        }
    }

    private var clock = 1_000L

    private fun share(vararg numbers: Int) = CarShare({ clock }, Scripted(*numbers))

    @Test
    fun startPicksASixDigitPin() {
        val s = share(42)
        assertFalse(s.active)
        s.start()
        assertTrue(s.active)
        assertEquals("000042", s.pin)
    }

    @Test
    fun pairingWorksOnlyWhileSharing() {
        val s = share(123456)
        assertTrue(s.pair("123456") is CarShare.PairResult.Wrong)
        s.start()
        val r = s.pair("123456")
        assertTrue(r is CarShare.PairResult.Ok)
        assertTrue(s.isValidToken((r as CarShare.PairResult.Ok).token))
        assertFalse(s.isValidToken("nope"))
        s.stop()
        assertFalse(s.isValidToken(r.token))
        assertTrue(s.pair("123456") is CarShare.PairResult.Wrong)
    }

    @Test
    fun lockoutReplacesThePinAndEndsOldSessions() {
        val s = share(111111, 222222, 333333)
        s.start()
        assertEquals("111111", s.pin)
        val good = (s.pair("111111") as CarShare.PairResult.Ok).token
        repeat(CarShare.MAX_WRONG_PINS - 1) { assertTrue(s.pair("999999") is CarShare.PairResult.Wrong) }
        val locked = s.pair("999999")
        assertTrue(locked is CarShare.PairResult.Locked)
        assertEquals(CarShare.LOCK_MS, (locked as CarShare.PairResult.Locked).retryMs)
        // The PIN changed, so the old one is useless, and sessions made with it are gone.
        assertNotEquals("111111", s.pin)
        assertFalse(s.isValidToken(good))
        val newPin = s.pin
        clock += 1000
        assertTrue("still locked", s.pair(newPin) is CarShare.PairResult.Locked)
        assertTrue(s.pair("111111") is CarShare.PairResult.Locked)
        clock += CarShare.LOCK_MS
        assertTrue("unlocked, old PIN refused", s.pair("111111") is CarShare.PairResult.Wrong)
        assertTrue("unlocked, new PIN accepted", s.pair(newPin) is CarShare.PairResult.Ok)
    }

    @Test
    fun aRightPinResetsTheCountOfWrongOnes() {
        val s = share(555555)
        s.start()
        repeat(CarShare.MAX_WRONG_PINS - 1) { s.pair("000000") }
        assertTrue(s.pair("555555") is CarShare.PairResult.Ok)
        repeat(CarShare.MAX_WRONG_PINS - 1) { assertTrue(s.pair("000000") is CarShare.PairResult.Wrong) }
    }

    @Test
    fun onlyTheNewestFewSessionsStayValid() {
        val s = share(7)
        s.start()
        val tokens = (1..CarShare.MAX_TOKENS + 2).map { (s.pair(s.pin) as CarShare.PairResult.Ok).token }
        assertEquals(tokens.size, tokens.toSet().size)
        assertFalse(s.isValidToken(tokens[0]))
        assertTrue(s.isValidToken(tokens.last()))
    }

    @Test
    fun playlistRules() {
        val s = share(1)
        s.add(Item("a"))
        s.add(Item("b"))
        s.add(Item("a"))
        assertEquals(listOf("a", "b"), s.items().map { it.id })
        s.play("b")
        assertEquals("b", s.current)
        s.play("missing")
        assertEquals("b", s.current)
        s.remove("b")
        assertEquals("", s.current)
        s.remove("missing")
        s.clear()
        assertEquals(0, s.items().size)
    }

    @Test
    fun playlistHasALimit() {
        val s = share(1)
        for (i in 0 until CarShare.MAX_ITEMS) assertTrue(s.add(Item("i$i")))
        assertFalse(s.add(Item("one-too-many")))
        assertTrue("replacing is always fine", s.add(Item("i0")))
    }

    @Test
    fun theStateTellsTheCarWhatChanged() {
        val s = share(1)
        s.add(Item("a", 99))
        val r0 = s.stateJson("Phone").getLong("rev")
        s.play("a")
        s.command("seekBy", -30_000)
        val j = s.stateJson("Phone")
        assertTrue(j.getLong("rev") > r0)
        assertEquals("a", j.getString("current"))
        assertEquals("seekBy", j.getJSONObject("cmd").getString("action"))
        assertEquals(-30_000L, j.getJSONObject("cmd").getLong("arg"))
        assertEquals(1L, j.getJSONObject("cmd").getLong("seq"))
        assertEquals(99L, j.getJSONArray("items").getJSONObject(0).getLong("size"))
    }

    @Test
    fun anItemThatCannotSayItsSizeDoesNotBreakTheState() {
        val s = share(1)
        s.add(Item("bad", fail = true))
        assertEquals(-1L, s.stateJson("P").getJSONArray("items").getJSONObject(0).getLong("size"))
    }

    @Test
    fun theCarCountsAsConnectedOnlyWhileItKeepsReporting() {
        val s = share(1)
        assertFalse(s.connected())
        s.report("a", 1000, 5000, "playing", "")
        assertTrue(s.connected())
        clock += CarShare.CONNECTED_WITHIN_MS + 1
        assertFalse(s.connected())
        s.report("a", 1000, 5000, "playing", "")
        s.carGone()
        assertNull(s.status)
    }

    @Test
    fun reportsAreTrimmedAndClamped() {
        val s = share(1)
        s.report("x".repeat(500), -5, -9, "y".repeat(100), "m".repeat(1000))
        val st = s.status!!
        assertEquals(64, st.itemId.length)
        assertEquals(0L, st.positionMs)
        assertEquals(0L, st.durationMs)
        assertEquals(16, st.state.length)
        assertEquals(200, st.message.length)
    }

    @Test
    fun listenersHearAboutChanges() {
        val s = share(1)
        var n = 0
        val l = { n++; Unit }
        s.addListener(l)
        s.start()
        s.add(Item("a"))
        s.play("a")
        s.command("pause")
        s.report("a", 0, 0, "playing", "")
        s.stop()
        assertEquals(6, n)
        s.removeListener(l)
        s.start()
        assertEquals(6, n)
    }
}
