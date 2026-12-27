package io.github.pahpuhbinny.cablelab.device

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import java.io.BufferedInputStream
import java.io.InputStream
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.util.Random
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

data class PcLinkState(
    val running: Boolean = false,
    /** Address to open on the computer, once USB tethering is on. */
    val usbUrl: String? = null,
    val downMBs: Float? = null, val upMBs: Float? = null, val viaUsb: Boolean = false, val error: String? = null,
)

/**
 * A tiny speed-test site the phone serves to the computer. It listens only on the USB network and on
 * loopback (for `adb forward`), so the numbers can't come from Wi-Fi and nobody else can reach it.
 */
class PcLink(private val page: () -> ByteArray) {
    val state = MutableStateFlow(PcLinkState())
    private val sockets = mutableMapOf<InetAddress, ServerSocket>()
    private var pool = Executors.newCachedThreadPool()
    @Volatile private var on = false
    private val turns = AtomicInteger()

    fun start() {
        if (on) return
        on = true
        state.value = PcLinkState(running = true)
        pool = Executors.newCachedThreadPool()
        pool.execute {
            while (on) {
                runCatching { bindAll() }
                try { Thread.sleep(1500) } catch (_: InterruptedException) { break }
            }
        }
    }

    fun stop() {
        on = false
        synchronized(sockets) { sockets.values.forEach { runCatching { it.close() } }; sockets.clear() }
        pool.shutdownNow()
        state.update { it.copy(running = false, usbUrl = null) }
    }

    private fun usbAddress(): InetAddress? = NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
        .filter { n -> USB_NAMES.any { n.name.startsWith(it) } && n.isUp }
        .flatMap { it.inetAddresses.toList() }.firstOrNull { it is Inet4Address }

    private fun bindAll() {
        val usb = usbAddress()
        val want = listOfNotNull(InetAddress.getByAddress(byteArrayOf(127, 0, 0, 1)), usb)
        synchronized(sockets) {
            if (!on) return
            sockets.keys.filter { it !in want }.forEach { sockets.remove(it)?.close() }
            for (a in want) if (a !in sockets) {
                val s = ServerSocket()
                s.reuseAddress = true
                try { s.bind(InetSocketAddress(a, PORT)) } catch (e: Exception) {
                    s.close(); state.update { it.copy(error = "Port $PORT is in use by another app.") }; return
                }
                sockets[a] = s
                pool.execute { accept(s, !a.isLoopbackAddress) }
            }
        }
        state.update { it.copy(usbUrl = usb?.let { a -> "http://${a.hostAddress}:$PORT" }, error = null) }
    }

    private fun accept(s: ServerSocket, viaUsb: Boolean) {
        while (on) {
            val c = try { s.accept() } catch (_: Exception) { return }
            runCatching { pool.execute { runCatching { c.use { serve(it, viaUsb) } } } }
        }
    }

    private fun serve(c: Socket, viaUsb: Boolean) {
        c.soTimeout = 15_000
        c.tcpNoDelay = true
        val inp = BufferedInputStream(c.getInputStream(), 1 shl 16)
        val out = c.getOutputStream()
        val request = readLine(inp).split(" ")
        var length = 0L
        while (true) {
            val h = readLine(inp)
            if (h.isEmpty()) break
            if (h.startsWith("content-length:", true)) length = h.substringAfter(':').trim().toLongOrNull() ?: 0
        }
        val path = request.getOrElse(1) { "/" }
        // A new request ends any download still draining, so the two can't share the cable.
        val turn = turns.incrementAndGet()
        fun reply(type: String, body: ByteArray, code: String = "200 OK") {
            out.write("HTTP/1.1 $code\r\nContent-Type: $type\r\nContent-Length: ${body.size}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n".toByteArray())
            out.write(body); out.flush()
        }
        when {
            path == "/" -> reply("text/html; charset=utf-8", page())
            path.startsWith("/down") -> {
                val block = ByteArray(1 shl 18).also { Random().nextBytes(it) }
                out.write("HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n".toByteArray())
                val t0 = System.nanoTime(); var sent = 0L
                // The computer closes the connection when it has measured enough.
                while (on && turns.get() == turn && System.nanoTime() - t0 < 12_000_000_000L) { out.write(block); sent += block.size }
            }
            path.startsWith("/up") -> {
                val buf = ByteArray(1 shl 18); var left = length.coerceAtMost(1L shl 31)
                while (left > 0) { val n = inp.read(buf, 0, minOf(buf.size.toLong(), left).toInt()); if (n < 0) break; left -= n }
                reply("text/plain", "ok".toByteArray())
            }
            path.startsWith("/result") -> {
                val q = path.substringAfter('?', "").split("&").associate { it.substringBefore('=') to it.substringAfter('=', "").toFloatOrNull() }
                fun ok(k: String) = q[k]?.takeIf { it.isFinite() && it > 0 && it < 10_000 }
                state.update { it.copy(downMBs = ok("down"), upMBs = ok("up"), viaUsb = viaUsb) }
                reply("text/plain", "ok".toByteArray())
            }
            else -> reply("text/plain", ByteArray(0), "404 Not Found")
        }
    }

    private fun readLine(i: InputStream): String {
        val b = StringBuilder()
        while (b.length < 8192) {
            val c = i.read()
            if (c < 0 || c == '\n'.code) break
            if (c != '\r'.code) b.append(c.toChar())
        }
        return b.toString()
    }

    companion object {
        const val PORT = 8377
        private val USB_NAMES = listOf("rndis", "usb", "ncm")
    }
}
