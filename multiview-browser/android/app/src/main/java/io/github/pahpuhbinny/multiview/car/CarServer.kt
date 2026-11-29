package io.github.pahpuhbinny.multiview.car

import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.IOException
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.Executors
import java.util.concurrent.Semaphore

/**
 * The little web server the car talks to. It only answers people on your own network, only
 * while you're sharing, and only after the PIN has been entered on the car.
 *
 *   GET /hello                       is this a Multiview phone? (no PIN)
 *   GET /pair?pin=123456             trade the PIN for a token
 *   GET /t/<token>/state             playlist, what to play, remote commands
 *   GET /t/<token>/video/<id>        the video (supports Range, so the car can seek)
 *   GET /t/<token>/thumb/<id>        a picture of it
 *   GET /t/<token>/report?...        what the car is playing
 *   GET /t/<token>/bye               the car is leaving
 */
class CarServer(
    private val share: CarShare,
    private val deviceName: () -> String = { "Phone" },
    /** Which machines may connect at all. The app limits this to the local network. */
    private val allowPeer: (InetAddress) -> Boolean = { true },
) {

    companion object {
        const val MAX_CONNECTIONS = 8
        private val idPattern = Regex("^[A-Za-z0-9_-]{1,64}(\\.[A-Za-z0-9]{2,4})?$")
    }

    @Volatile private var server: ServerSocket? = null
    private val permits = Semaphore(MAX_CONNECTIONS)
    private val pool = Executors.newCachedThreadPool { r -> Thread(r, "car-http").apply { isDaemon = true } }

    /** Starts listening on [preferred] (or the next free port) and returns the port. */
    @Synchronized
    fun start(preferred: Int = 8765): Int {
        server?.let { return it.localPort }
        var lastError: IOException? = null
        for (port in preferred..preferred + 10) {
            try {
                val s = ServerSocket()
                s.reuseAddress = true
                s.bind(InetSocketAddress(port), 16)
                server = s
                Thread({ acceptLoop(s) }, "car-accept").apply { isDaemon = true }.start()
                return s.localPort
            } catch (e: IOException) {
                lastError = e
            }
        }
        throw lastError ?: IOException("No free port")
    }

    @Synchronized
    fun stop() {
        try {
            server?.close()
        } catch (e: IOException) {
        }
        server = null
        pool.shutdownNow()
    }

    private fun acceptLoop(s: ServerSocket) {
        while (!s.isClosed) {
            val sock = try {
                s.accept()
            } catch (e: IOException) {
                return
            }
            if (!allowPeer(sock.inetAddress)) {
                closeQuietly(sock)
                continue
            }
            if (!permits.tryAcquire()) {
                try {
                    Http.writeBody(sock.getOutputStream(), 503, "application/json", """{"error":"busy"}""".toByteArray())
                } catch (e: IOException) {
                }
                closeQuietly(sock)
                continue
            }
            try {
                pool.execute {
                    try {
                        handle(sock)
                    } finally {
                        permits.release()
                    }
                }
            } catch (e: Exception) {
                permits.release()
                closeQuietly(sock)
            }
        }
    }

    private fun closeQuietly(s: Socket) {
        try {
            s.close()
        } catch (e: IOException) {
        }
    }

    private fun handle(sock: Socket) {
        try {
            sock.soTimeout = 10_000
            sock.tcpNoDelay = true
            sock.keepAlive = true
            val input = BufferedInputStream(sock.getInputStream(), 4096)
            val out = BufferedOutputStream(sock.getOutputStream(), 16 * 1024)
            val req = Http.readRequest(input)
            if (req == null) {
                json(out, 400, JSONObject().put("error", "bad request"))
            } else if (req.method != "GET" && req.method != "HEAD") {
                json(out, 405, JSONObject().put("error", "GET only"))
            } else {
                route(req, out)
            }
            out.flush()
        } catch (e: IOException) {
            // The car went away mid-way; nothing to do.
        } catch (e: Exception) {
            try {
                json(BufferedOutputStream(sock.getOutputStream()), 500, JSONObject().put("error", "server error"))
            } catch (ignored: Exception) {
            }
        } finally {
            closeQuietly(sock)
        }
    }

    private fun json(out: OutputStream, status: Int, o: JSONObject, head: Boolean = false) {
        Http.writeBody(out, status, "application/json; charset=utf-8", o.toString().toByteArray(Charsets.UTF_8), !head)
    }

    private fun route(req: HttpRequest, out: OutputStream) {
        val head = req.method == "HEAD"
        val path = req.path
        when {
            path == "/" -> Http.writeBody(out, 200, "text/plain; charset=utf-8", "Multiview car sharing\n".toByteArray(), !head)
            path == "/hello" -> json(
                out, 200,
                JSONObject().put("app", "Multiview").put("v", 1).put("name", deviceName()).put("sharing", share.active), head
            )
            path == "/pair" -> pair(req, out)
            path.startsWith("/t/") -> {
                val rest = path.removePrefix("/t/")
                val slash = rest.indexOf('/')
                if (slash <= 0) return json(out, 404, JSONObject().put("error", "not found"), head)
                val token = rest.substring(0, slash)
                val action = rest.substring(slash + 1)
                if (!share.isValidToken(token)) return json(out, 403, JSONObject().put("error", "not paired"), head)
                authorised(req, action, out)
            }
            else -> json(out, 404, JSONObject().put("error", "not found"), head)
        }
    }

    private fun pair(req: HttpRequest, out: OutputStream) {
        if (!share.active) return json(out, 503, JSONObject().put("error", "sharing is off"))
        when (val r = share.pair(req.query["pin"].orEmpty().take(32))) {
            is CarShare.PairResult.Ok -> json(out, 200, JSONObject().put("token", r.token))
            is CarShare.PairResult.Wrong -> json(out, 403, JSONObject().put("error", "wrong PIN"))
            is CarShare.PairResult.Locked -> json(out, 429, JSONObject().put("error", "too many wrong PINs").put("retryMs", r.retryMs))
        }
    }

    private fun authorised(req: HttpRequest, action: String, out: OutputStream) {
        val head = req.method == "HEAD"
        when {
            action == "state" -> json(out, 200, share.stateJson(deviceName()), head)
            action == "report" -> {
                val q = req.query
                share.report(
                    q["id"].orEmpty(), q["pos"]?.toLongOrNull() ?: 0L, q["dur"]?.toLongOrNull() ?: 0L,
                    q["state"].orEmpty(), q["msg"].orEmpty()
                )
                json(out, 200, JSONObject().put("ok", true), head)
            }
            action == "bye" -> {
                share.carGone()
                json(out, 200, JSONObject().put("ok", true), head)
            }
            action.startsWith("video/") || action.startsWith("thumb/") -> {
                val raw = action.substringAfter('/')
                if (!idPattern.matches(raw)) return json(out, 404, JSONObject().put("error", "not found"), head)
                val item = share.item(raw.substringBefore('.')) ?: return json(out, 404, JSONObject().put("error", "no such video"), head)
                if (action.startsWith("video/")) serveVideo(req, item, out) else serveThumb(item, out, head)
            }
            else -> json(out, 404, JSONObject().put("error", "not found"), head)
        }
    }

    private fun serveThumb(item: CarItem, out: OutputStream, head: Boolean) {
        val bytes = try {
            item.thumbnail()
        } catch (e: Exception) {
            null
        } ?: return json(out, 404, JSONObject().put("error", "no picture"), head)
        Http.writeBody(out, 200, "image/jpeg", bytes, !head)
    }

    private fun serveVideo(req: HttpRequest, item: CarItem, out: OutputStream) {
        val head = req.method == "HEAD"
        val size = try {
            item.size()
        } catch (e: Exception) {
            return json(out, 502, JSONObject().put("error", "couldn't open the video"), head)
        }
        var start = 0L
        var end = size - 1
        var status = 200
        val headers = LinkedHashMap<String, String>()
        headers["Content-Type"] = item.mime
        when (val r = Http.parseRange(req.headers["range"], size)) {
            is RangeResult.Unsatisfiable -> {
                Http.writeHead(out, 416, mapOf("Content-Range" to "bytes */$size", "Content-Length" to "0"))
                return
            }
            is RangeResult.Part -> {
                start = r.start
                end = r.end
                status = 206
                headers["Content-Range"] = "bytes $start-$end/$size"
            }
            is RangeResult.Whole -> {}
        }
        if (size >= 0) {
            headers["Accept-Ranges"] = "bytes"
            headers["Content-Length"] = (end - start + 1).toString()
        }
        if (head) return Http.writeHead(out, status, headers)
        val stream = try {
            item.open(start)
        } catch (e: Exception) {
            return json(out, 502, JSONObject().put("error", "couldn't open the video"))
        }
        stream.use { input ->
            Http.writeHead(out, status, headers)
            var left = if (size >= 0) end - start + 1 else Long.MAX_VALUE
            val buf = ByteArray(64 * 1024)
            while (left > 0) {
                val n = input.read(buf, 0, minOf(buf.size.toLong(), left).toInt())
                if (n < 0) break
                out.write(buf, 0, n)
                left -= n
            }
        }
    }
}

/** Which machines count as being on your own network. */
object CarServerPeers {
    /** Loopback, local network, link-local, carrier-grade NAT (some hotspots) and IPv6 private addresses. */
    fun isLocal(a: InetAddress): Boolean =
        io.github.pahpuhbinny.multiview.ext.HostPolicy.isPrivateAddress(a.address)
}
