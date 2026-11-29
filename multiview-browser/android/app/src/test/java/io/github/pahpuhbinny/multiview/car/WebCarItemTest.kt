package io.github.pahpuhbinny.multiview.car

import io.github.pahpuhbinny.carlink.CarClient
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.io.IOException
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.URL
import kotlin.random.Random

class WebCarItemTest {

    private lateinit var site: ServerSocket
    private var webPort = 0
    private val data = Random(5).nextBytes(100_000)
    private val seen = java.util.Collections.synchronizedList(ArrayList<String>())

    private fun send(out: OutputStream, code: Int, body: ByteArray, extra: Map<String, String> = emptyMap()) {
        Http.writeHead(out, code, mapOf("Content-Length" to body.size.toString()) + extra)
        out.write(body)
    }

    /** A tiny pretend website made from the same HTTP helpers the phone uses. */
    private fun answer(req: HttpRequest, out: OutputStream) {
        when (req.path) {
            // Supports Range.
            "/range.mp4" -> {
                seen.add("range:" + req.headers["range"])
                when (val r = Http.parseRange(req.headers["range"], data.size.toLong())) {
                    is RangeResult.Part -> send(
                        out, 206, data.copyOfRange(r.start.toInt(), r.end.toInt() + 1),
                        mapOf("Content-Range" to "bytes ${r.start}-${r.end}/${data.size}")
                    )
                    else -> send(out, 200, data)
                }
            }
            // Ignores Range.
            "/norange.mp4" -> send(out, 200, data)
            "/redirect" -> send(out, 302, ByteArray(0), mapOf("Location" to "/range.mp4"))
            "/elsewhere" -> send(out, 302, ByteArray(0), mapOf("Location" to "http://127.0.0.1:$webPort/blocked.mp4"))
            "/blocked.mp4" -> send(out, 200, data)
            "/private.mp4" -> {
                val ok = req.headers["cookie"] == "session=abc" && req.headers["referer"] == "https://site.test/watch" && req.headers["user-agent"] == "TestAgent"
                send(out, if (ok) 200 else 403, if (ok) data else ByteArray(0))
            }
            else -> send(out, 404, ByteArray(0))
        }
    }

    @Before
    fun startSite() {
        site = ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"))
        webPort = site.localPort
        Thread {
            while (!site.isClosed) {
                val sock = try {
                    site.accept()
                } catch (e: IOException) {
                    return@Thread
                }
                Thread {
                    try {
                        sock.use {
                            val req = Http.readRequest(java.io.BufferedInputStream(it.getInputStream()))
                            if (req != null) {
                                val out = java.io.BufferedOutputStream(it.getOutputStream())
                                answer(req, out)
                                out.flush()
                            }
                        }
                    } catch (e: IOException) {
                    }
                }.start()
            }
        }.apply { isDaemon = true }.start()
    }

    @After
    fun stopSite() = site.close()

    private fun item(path: String, policy: (URL) -> String? = { null }) = WebCarItem(
        "w1", "Web", "video/mp4", 0, 0, 0, "http://127.0.0.1:$webPort$path", "TestAgent", "https://site.test/watch",
        cookies = { if (it.contains("/private")) "session=abc" else null }, policy = policy,
    )

    @Test
    fun learnsTheSizeWithoutDownloadingTheFile() {
        assertEquals(data.size.toLong(), item("/range.mp4").size())
        assertEquals("only the first byte was asked for", listOf("range:bytes=0-0"), seen)
        assertEquals(data.size.toLong(), item("/norange.mp4").size())
    }

    @Test
    fun readsFromAnyPosition() {
        val i = item("/range.mp4")
        assertArrayEquals(data, i.open(0).use { it.readBytes() })
        assertArrayEquals(data.copyOfRange(60_000, data.size), i.open(60_000).use { it.readBytes() })
    }

    @Test
    fun aSiteThatIgnoresRangeIsSkippedAhead() {
        val i = item("/norange.mp4")
        assertArrayEquals(data.copyOfRange(12_345, data.size), i.open(12_345).use { it.readBytes() })
    }

    @Test
    fun followsRedirects() {
        assertArrayEquals(data, item("/redirect").open(0).use { it.readBytes() })
    }

    @Test
    fun sendsTheCookiesRefererAndAgent() {
        assertArrayEquals(data, item("/private.mp4").open(0).use { it.readBytes() })
    }

    @Test
    fun siteErrorsBecomeErrors() {
        try {
            item("/nothing-here").open(0)
            fail()
        } catch (e: IOException) {
            assertTrue(e.message!!.contains("404"))
        }
        try {
            item("/private.mp4").let { WebCarItem("x", "x", "video/mp4", 0, 0, 0, "http://127.0.0.1:$webPort/private.mp4", "Other", "", { null }, { null }) }.size()
            fail()
        } catch (e: IOException) {
            assertTrue(e.message!!.contains("403"))
        }
    }

    @Test
    fun thePolicyDecidesWhichAddressesMayBeFetched() {
        val refuseAll = item("/range.mp4") { "Not allowed here" }
        try {
            refuseAll.size()
            fail()
        } catch (e: IOException) {
            assertEquals("Not allowed here", e.message)
        }
        // A redirect to somewhere the policy refuses is refused too.
        val onlyOrigin = item("/elsewhere") { if (it.path == "/blocked.mp4") "Redirected somewhere blocked" else null }
        try {
            onlyOrigin.open(0)
            fail()
        } catch (e: IOException) {
            assertEquals("Redirected somewhere blocked", e.message)
        }
    }

    @Test
    fun endToEndThroughTheCarServer() {
        val share = CarShare()
        val server = CarServer(share)
        val port = server.start(0)
        try {
            share.add(item("/range.mp4"))
            share.start()
            val c = CarClient("127.0.0.1", port, "")
            c.pair(share.pin)
            assertEquals(data.size.toLong(), c.state().items[0].size)
            val conn = URL(c.videoUrl("w1")).openConnection() as HttpURLConnection
            conn.setRequestProperty("Range", "bytes=1000-1999")
            assertEquals(206, conn.responseCode)
            assertEquals("bytes 1000-1999/${data.size}", conn.getHeaderField("Content-Range"))
            assertArrayEquals(data.copyOfRange(1000, 2000), conn.inputStream.readBytes())
            // The car only ever names an item; it can't make the phone fetch an address of its own.
            assertEquals(404, (URL("http://127.0.0.1:$port/t/${c.token()}/video/http%3A%2F%2Fevil").openConnection() as HttpURLConnection).responseCode)
        } finally {
            server.stop()
        }
    }
}
