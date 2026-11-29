package io.github.pahpuhbinny.multiview.car

import io.github.pahpuhbinny.carlink.CarClient
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.Socket
import java.net.URL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.random.Random

/**
 * Runs the phone's real server and the car receiver's real client against each other over
 * localhost: pairing, the playlist, remote commands, and seeking inside a video.
 */
class CarProtocolTest {

    private class BytesItem(
        id: String,
        private val data: ByteArray,
        private val knownSize: Boolean = true,
        private val picture: ByteArray? = null,
        mime: String = "video/mp4",
    ) : CarItem(id, "Video $id", mime, 90_000, 1280, 720) {
        override fun size() = if (knownSize) data.size.toLong() else -1L
        override fun open(start: Long): InputStream = ByteArrayInputStream(data, start.toInt(), data.size - start.toInt())
        override fun thumbnail() = picture
    }

    private lateinit var share: CarShare
    private lateinit var server: CarServer
    private var port = 0
    private val video = Random(11).nextBytes(300_000)
    private val picture = byteArrayOf(1, 2, 3, 4, 5)

    @Before
    fun start() {
        share = CarShare()
        server = CarServer(share, deviceName = { "Test phone" })
        port = server.start(0)
        share.add(BytesItem("aaa1", video, picture = picture))
        share.add(BytesItem("bbb2", video.copyOf(1000), mime = "video/webm"))
    }

    @After
    fun stop() = server.stop()

    private fun client(token: String = "") = CarClient("127.0.0.1", port, token)

    private fun paired(): CarClient {
        share.start()
        return client().also { it.pair(share.pin) }
    }

    private fun get(path: String, range: String? = null, method: String = "GET"): Triple<Int, Map<String, String>, ByteArray> {
        val c = URL("http://127.0.0.1:$port$path").openConnection() as HttpURLConnection
        c.requestMethod = method
        range?.let { c.setRequestProperty("Range", it) }
        val code = c.responseCode
        val headers = c.headerFields.filterKeys { it != null }.mapKeys { it.key.lowercase() }.mapValues { it.value.first() }
        val body = (if (code >= 400) c.errorStream else c.inputStream)?.readBytes() ?: ByteArray(0)
        return Triple(code, headers, body)
    }

    // ------------------------------------------------------------------ pairing

    @Test
    fun helloNeedsNoPin() {
        val h = client().hello()
        assertEquals("Multiview", h.app)
        assertEquals("Test phone", h.name)
        assertEquals(CarClient.PROTOCOL, h.version)
    }

    @Test
    fun pairingWithTheRightPinGivesAWorkingToken() {
        val c = paired()
        assertEquals(32, c.token().length)
        assertEquals("Test phone", c.state().name)
    }

    @Test
    fun wrongPinIsRefused() {
        share.start()
        val wrong = if (share.pin == "000000") "111111" else "000000"
        try {
            client().pair(wrong)
            fail()
        } catch (e: CarClient.ApiException) {
            assertEquals(403, e.status)
        }
    }

    @Test
    fun fiveWrongPinsLockItAndRotateThePin() {
        share.start()
        val oldPin = share.pin
        val c = client()
        val wrong = if (oldPin == "000000") "111111" else "000000"
        var locked: CarClient.ApiException? = null
        for (i in 1..CarShare.MAX_WRONG_PINS) {
            try {
                c.pair(wrong)
            } catch (e: CarClient.ApiException) {
                if (e.status == 429) locked = e
            }
        }
        assertNotNull("the fifth wrong PIN should lock", locked)
        assertTrue(locked!!.retryMs > 0)
        // Even the right PIN is refused while locked. (CarShareTest checks the PIN is replaced.)
        try {
            c.pair(oldPin)
            fail()
        } catch (e: CarClient.ApiException) {
            assertEquals(429, e.status)
        }
    }

    @Test
    fun noTokenNoAccess() {
        share.start()
        for (path in listOf("/t/nope/state", "/t/nope/video/aaa1", "/t/nope/thumb/aaa1", "/t/nope/report", "/t/nope/bye")) {
            assertEquals(path, 403, get(path).first)
        }
        assertEquals(404, get("/t//state").first)
        assertEquals(404, get("/t/onlytoken").first)
    }

    @Test
    fun stoppingSharingEndsEverySession() {
        val c = paired()
        assertNotNull(c.state())
        share.stop()
        try {
            c.state()
            fail()
        } catch (e: CarClient.ApiException) {
            assertEquals(403, e.status)
        }
        try {
            client().pair(share.pin)
            fail()
        } catch (e: CarClient.ApiException) {
            assertEquals(503, e.status)
        }
        // The next time you start, the old session is gone and a new PIN is needed.
        share.start()
        try {
            c.state()
            fail()
        } catch (e: CarClient.ApiException) {
            assertEquals(403, e.status)
        }
    }

    // ------------------------------------------------------------------ playlist and remote control

    @Test
    fun stateCarriesThePlaylistWhatToPlayAndCommands() {
        val c = paired()
        share.play("bbb2")
        share.command("seek", 12_345)
        val s = c.state()
        assertEquals(listOf("aaa1", "bbb2"), s.items.map { it.id })
        assertEquals("Video aaa1", s.items[0].title)
        assertEquals(300_000L, s.items[0].size)
        assertEquals(1000L, s.items[1].size)
        assertEquals("video/webm", s.items[1].mime)
        assertEquals(1280, s.items[0].width)
        assertEquals(90_000L, s.items[0].durationMs)
        assertEquals("bbb2", s.current)
        assertEquals("seek", s.cmd.action)
        assertEquals(12_345L, s.cmd.arg)
        val before = s.cmd.seq
        share.command("pause")
        val s2 = c.state()
        assertEquals(before + 1, s2.cmd.seq)
        assertEquals("pause", s2.cmd.action)
        assertTrue(s2.rev > s.rev)
    }

    @Test
    fun removingTheCurrentVideoClearsIt() {
        val c = paired()
        share.play("aaa1")
        share.remove("aaa1")
        val s = c.state()
        assertEquals("", s.current)
        assertEquals(listOf("bbb2"), s.items.map { it.id })
    }

    @Test
    fun theCarReportsWhatItIsPlaying() {
        val c = paired()
        assertFalse(share.connected())
        c.report("aaa1", 4_000, 90_000, "playing", null)
        val st = share.status!!
        assertEquals("aaa1", st.itemId)
        assertEquals(4_000L, st.positionMs)
        assertEquals("playing", st.state)
        assertTrue(share.connected())
        c.report("aaa1", 0, 0, "error", "That format can't play: it's HEVC & 4K")
        assertEquals("That format can't play: it's HEVC & 4K", share.status!!.message)
        c.bye()
        assertNull(share.status)
    }

    // ------------------------------------------------------------------ videos

    @Test
    fun sendsTheWholeVideo() {
        val c = paired()
        val (code, headers, body) = get("/t/${c.token()}/video/aaa1")
        assertEquals(200, code)
        assertArrayEquals(video, body)
        assertEquals("300000", headers["content-length"])
        assertEquals("bytes", headers["accept-ranges"])
        assertEquals("video/mp4", headers["content-type"])
    }

    @Test
    fun theClientsUrlPlaysAndAnExtensionIsAccepted() {
        val c = paired()
        val url = c.videoUrl("aaa1")
        assertEquals(video.size, URL(url).readBytes().size)
        assertEquals(200, get("/t/${c.token()}/video/aaa1.mp4").first)
        assertEquals(200, get("/t/${c.token()}/video/bbb2.webm").first)
    }

    @Test
    fun seekingWithRanges() {
        val t = paired().token()
        val path = "/t/$t/video/aaa1"
        val n = video.size
        get(path, "bytes=10-19").let { (code, h, body) ->
            assertEquals(206, code)
            assertEquals("bytes 10-19/$n", h["content-range"])
            assertEquals("10", h["content-length"])
            assertArrayEquals(video.copyOfRange(10, 20), body)
        }
        get(path, "bytes=299990-").let { (code, h, body) ->
            assertEquals(206, code)
            assertEquals("bytes 299990-${n - 1}/$n", h["content-range"])
            assertArrayEquals(video.copyOfRange(299990, n), body)
        }
        get(path, "bytes=-5").let { (code, _, body) ->
            assertEquals(206, code)
            assertArrayEquals(video.copyOfRange(n - 5, n), body)
        }
        get(path, "bytes=5-999999999").let { (code, h, body) ->
            assertEquals(206, code)
            assertEquals("bytes 5-${n - 1}/$n", h["content-range"])
            assertEquals(n - 5, body.size)
        }
        get(path, "bytes=0-0").let { (code, _, body) ->
            assertEquals(206, code)
            assertEquals(1, body.size)
        }
    }

    @Test
    fun badRangesAreHandledPolitely() {
        val t = paired().token()
        val path = "/t/$t/video/aaa1"
        val (code, h, _) = get(path, "bytes=999999-")
        assertEquals(416, code)
        assertEquals("bytes */${video.size}", h["content-range"])
        for (ignored in listOf("bytes=abc", "bytes=9-3", "items=1-5", "bytes=0-1,5-9", "bytes=")) {
            val r = get(path, ignored)
            assertEquals(ignored, 200, r.first)
            assertEquals(video.size, r.third.size)
        }
    }

    @Test
    fun headGivesHeadersOnly() {
        val t = paired().token()
        val (code, headers, body) = get("/t/$t/video/aaa1", method = "HEAD")
        assertEquals(200, code)
        assertEquals("300000", headers["content-length"])
        assertEquals(0, body.size)
        assertEquals(206, get("/t/$t/video/aaa1", "bytes=0-9", "HEAD").first)
    }

    @Test
    fun aVideoOfUnknownSizeStreamsButCannotSeek() {
        share.add(BytesItem("ccc3", video.copyOf(70_000), knownSize = false))
        val t = paired().token()
        val (code, headers, body) = get("/t/$t/video/ccc3", "bytes=100-200")
        assertEquals(200, code)
        assertNull(headers["content-length"])
        assertNull(headers["accept-ranges"])
        assertEquals(70_000, body.size)
    }

    @Test
    fun thumbnails() {
        val c = paired()
        assertArrayEquals(picture, c.thumb("aaa1"))
        try {
            c.thumb("bbb2")
            fail()
        } catch (e: CarClient.ApiException) {
            assertEquals(404, e.status)
        }
    }

    @Test
    fun unknownVideosAndNastyIdsAreNotFound() {
        val t = paired().token()
        for (id in listOf("zzz", "..%2Fetc%2Fpasswd", "a.b.c.d", "%00", "aaa1/extra", "." , "a".repeat(200))) {
            assertEquals(id, 404, get("/t/$t/video/$id").first)
        }
    }

    @Test
    fun aCarThatHangsUpMidVideoDoesNotBreakTheServer() {
        val t = paired().token()
        val big = Random(3).nextBytes(8_000_000)
        share.add(BytesItem("big4", big))
        Socket("127.0.0.1", port).use { s ->
            s.getOutputStream().write("GET /t/$t/video/big4 HTTP/1.1\r\nHost: x\r\n\r\n".toByteArray())
            s.getOutputStream().flush()
            val buf = ByteArray(1000)
            s.getInputStream().read(buf)
        }
        // Still serving.
        assertEquals(200, get("/hello").first)
        assertEquals(big.size, get("/t/$t/video/big4").third.size)
    }

    // ------------------------------------------------------------------ rough requests

    private fun raw(request: String): String =
        Socket("127.0.0.1", port).use { s ->
            s.soTimeout = 5000
            s.getOutputStream().write(request.toByteArray(Charsets.ISO_8859_1))
            s.getOutputStream().flush()
            s.getInputStream().readBytes().toString(Charsets.ISO_8859_1)
        }

    @Test
    fun onlyGetAndHeadAreAccepted() {
        assertTrue(raw("POST /hello HTTP/1.1\r\nContent-Length: 0\r\n\r\n").startsWith("HTTP/1.1 405"))
        assertTrue(raw("DELETE /hello HTTP/1.1\r\n\r\n").startsWith("HTTP/1.1 405"))
    }

    @Test
    fun garbageAndOversizedRequestsAreRejected() {
        assertTrue(raw("this is not http\r\n\r\n").startsWith("HTTP/1.1 400"))
        assertTrue(raw("GET hello HTTP/1.1\r\n\r\n").startsWith("HTTP/1.1 400"))
        assertTrue(raw("GET http://evil/ HTTP/1.1\r\n\r\n").startsWith("HTTP/1.1 400"))
        assertTrue(raw("GET /hello HTTP/1.1\r\nX-Big: " + "a".repeat(40_000) + "\r\n\r\n").startsWith("HTTP/1.1 400"))
        assertEquals(200, get("/hello").first)
    }

    @Test
    fun unknownPathsAreNotFound() {
        assertEquals(404, get("/admin").first)
        assertEquals(404, get("/t").first)
        assertEquals(200, get("/").first)
    }

    @Test
    fun servesSeveralCarsAtOnce() {
        val t = paired().token()
        val pool = Executors.newFixedThreadPool(6)
        val done = CountDownLatch(12)
        val ok = java.util.concurrent.atomic.AtomicInteger()
        repeat(12) {
            pool.execute {
                try {
                    if (get("/t/$t/video/aaa1").third.size == video.size) ok.incrementAndGet()
                } finally {
                    done.countDown()
                }
            }
        }
        assertTrue(done.await(30, TimeUnit.SECONDS))
        pool.shutdown()
        assertEquals(12, ok.get())
    }

    @Test
    fun peersOutsideTheLocalNetworkAreTurnedAway() {
        val closed = CarServer(share, allowPeer = { false })
        val p = closed.start(0)
        try {
            try {
                CarClient("127.0.0.1", p, "").hello()
                fail("should not answer")
            } catch (e: java.io.IOException) {
                // refused or reset: fine
            }
        } finally {
            closed.stop()
        }
        assertTrue(CarServerPeers.isLocal(InetAddress.getByName("192.168.1.20")))
        assertTrue(CarServerPeers.isLocal(InetAddress.getByName("10.1.2.3")))
        assertTrue(CarServerPeers.isLocal(InetAddress.getByName("127.0.0.1")))
        assertTrue(CarServerPeers.isLocal(InetAddress.getByName("169.254.3.4")))
        assertTrue(CarServerPeers.isLocal(InetAddress.getByName("100.70.1.1")))
        assertFalse(CarServerPeers.isLocal(InetAddress.getByName("8.8.8.8")))
        assertFalse(CarServerPeers.isLocal(InetAddress.getByName("93.184.216.34")))
    }
}
