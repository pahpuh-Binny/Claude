package io.github.pahpuhbinny.cablelab

import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import io.github.pahpuhbinny.cablelab.core.*
import io.github.pahpuhbinny.cablelab.device.PcLink
import io.github.pahpuhbinny.cablelab.device.Shell
import io.github.pahpuhbinny.cablelab.device.Store
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.Proxy
import java.net.URL

@RunWith(AndroidJUnit4::class)
@Config(sdk = [35], application = android.app.Application::class)
class DeviceTest {
    @Test fun `saved cables and sessions survive a restart`() {
        val ctx = ApplicationProvider.getApplicationContext<android.app.Application>()
        val t = ChargeTest(5, 30, 18.5f, 22f, 15f, 4f, 0, 1.5f, 40, Plug.AC, 25f, listOf("why"))
        val full = Cable("a", "Black", "note", t, true, 10_000, false, 400f, 300f, 30f, 28f, 0, "4K", 20, 0, 100, "10 Gbps", listOf("w"), 9)
        val c = listOf(full, Cable("b", "Empty"), Cable("c", "No data", dataWires = false))
        val s = listOf(Session(1, 2, Plug.USB, 10, 20, 5f, 6f, 30f, null, 4))
        Store(ctx).apply { cables = c; sessions = s; activeCable = "a" }
        Store(ctx).apply { assertEquals(c, cables); assertEquals(s, sessions); assertEquals("a", activeCable) }
    }

    @Test fun `computer speed test over loopback`() {
        val link = PcLink { "<html>page</html>".toByteArray() }
        link.start()
        try {
            fun open(p: String) = URL("http://127.0.0.1:${PcLink.PORT}$p").openConnection(Proxy.NO_PROXY) as HttpURLConnection
            var page = ""
            for (i in 0 until 50) { page = runCatching { open("/").inputStream.bufferedReader().readText() }.getOrDefault(""); if (page.isNotEmpty()) break; Thread.sleep(100) }
            assertEquals("<html>page</html>", page)
            val d = open("/down"); val buf = ByteArray(1 shl 20); var n = 0
            d.inputStream.use { i -> while (n < 50_000_000) n += i.read(buf) }
            assertTrue(n >= 50_000_000)
            val u = open("/up"); u.requestMethod = "POST"; u.doOutput = true; u.setFixedLengthStreamingMode(5_000_000)
            u.outputStream.use { it.write(ByteArray(5_000_000)) }
            assertEquals(200, u.responseCode)
            assertEquals(200, open("/result?down=35.5&up=NaN").responseCode)
            assertEquals(35.5f, link.state.value.downMBs!!, 0.01f); assertNull(link.state.value.upMBs)
            assertEquals(404, open("/etc/passwd").responseCode)
            // Never reachable from Wi-Fi: only loopback is bound when no USB network exists.
            val others = java.net.NetworkInterface.getNetworkInterfaces().toList().flatMap { it.inetAddresses.toList() }.filter { !it.isLoopbackAddress && it is java.net.Inet4Address }
            others.forEach { a: InetAddress -> assertThrows(java.io.IOException::class.java) { java.net.Socket(a, PcLink.PORT).close() } }
        } finally {
            link.stop()
        }
    }

    @Test fun `type-c reader script is valid shell`() {
        val out = Shell.run("sh", "-c", Shell.READ_TYPEC)
        assertFalse(out, out.contains("yntax"))
    }
}
