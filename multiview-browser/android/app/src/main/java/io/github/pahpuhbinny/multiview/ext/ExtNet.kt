package io.github.pahpuhbinny.multiview.ext

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.util.Locale

/**
 * Web requests made for extensions: from scripts (GM_xmlhttpRequest) and when installing.
 * Every address, including each redirect, goes through a policy first. No cookies are sent
 * or kept, so a script can't ride on your logins.
 */
object ExtNet {

    class Failure(message: String) : IOException(message)
    class Cancelled : IOException("cancelled")
    class TimedOut : IOException("timeout")

    class Response(
        val status: Int,
        val statusText: String,
        val finalUrl: String,
        val headers: String,
        val contentType: String,
        val body: ByteArray,
    )

    private val forbiddenHeaders = setOf(
        "cookie", "cookie2", "host", "content-length", "connection", "transfer-encoding", "upgrade", "te", "trailer",
        "expect", "keep-alive", "via", "set-cookie",
    )
    val allowedMethods = setOf("GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS")
    const val MAX_REQUEST_BODY = 1024 * 1024

    /** Drops headers a script must not set (cookies, host, framing) and anything that could split a request. */
    fun cleanHeaders(h: Map<String, String>): Map<String, String> {
        val out = LinkedHashMap<String, String>()
        for ((k, v) in h) {
            val name = k.trim()
            val lower = name.lowercase(Locale.ROOT)
            if (name.isEmpty() || name.length > 100 || v.length > 4000) continue
            if (lower in forbiddenHeaders || lower.startsWith("proxy-") || lower.startsWith("sec-")) continue
            if (name.any { it == '\r' || it == '\n' || it == ':' } || v.any { it == '\r' || it == '\n' }) continue
            out[name] = v
        }
        return out
    }

    /**
     * Fetches [url]. [policy] returns a reason to refuse an address, or null to allow it; it runs for
     * the first address and every redirect. Throws [Failure], [TimedOut] or [Cancelled].
     */
    fun fetch(
        url: String,
        method: String,
        headers: Map<String, String>,
        body: String?,
        timeoutMs: Int,
        maxBytes: Int,
        userAgent: String,
        policy: (URL) -> String?,
        cancelled: () -> Boolean,
        onProgress: ((loaded: Long, total: Long) -> Unit)? = null,
    ): Response {
        var current = try {
            URL(url)
        } catch (e: Exception) {
            throw Failure("Invalid address")
        }
        var verb = method
        var payload = body?.toByteArray(Charsets.UTF_8)
        if (payload != null && payload.size > MAX_REQUEST_BODY) throw Failure("The request is too large")
        val clean = cleanHeaders(headers)
        var redirects = 0
        val deadline = System.currentTimeMillis() + (if (timeoutMs > 0) timeoutMs else 60_000)
        while (true) {
            if (cancelled()) throw Cancelled()
            policy(current)?.let { throw Failure(it) }
            val c = current.openConnection() as HttpURLConnection
            try {
                c.instanceFollowRedirects = false
                c.requestMethod = verb
                val left = (deadline - System.currentTimeMillis()).toInt()
                if (left <= 0) throw TimedOut()
                c.connectTimeout = minOf(left, 20_000)
                c.readTimeout = minOf(left, 30_000)
                c.setRequestProperty("User-Agent", userAgent)
                c.setRequestProperty("Accept", "*/*")
                for ((k, v) in clean) c.setRequestProperty(k, v)
                if (payload != null && verb != "GET" && verb != "HEAD") {
                    c.doOutput = true
                    c.setFixedLengthStreamingMode(payload.size)
                    c.outputStream.use { it.write(payload!!) }
                }
                val code = c.responseCode
                if (code in 300..399 && code != 304) {
                    val loc = c.getHeaderField("Location")
                    if (loc == null || ++redirects > 10) throw Failure("Too many redirects")
                    current = try {
                        URL(current, loc)
                    } catch (e: Exception) {
                        throw Failure("Bad redirect")
                    }
                    if (code == 301 || code == 302 || code == 303) {
                        if (verb != "GET" && verb != "HEAD") verb = "GET"
                        payload = null
                    }
                    continue
                }
                val stream = if (code >= 400) c.errorStream else c.inputStream
                val out = ByteArrayOutputStream()
                if (stream != null && verb != "HEAD") {
                    val total = c.contentLengthLong
                    val buf = ByteArray(32 * 1024)
                    var loaded = 0L
                    stream.use { s ->
                        while (true) {
                            if (cancelled()) throw Cancelled()
                            if (System.currentTimeMillis() > deadline) throw TimedOut()
                            val n = s.read(buf)
                            if (n < 0) break
                            loaded += n
                            if (loaded > maxBytes) throw Failure("The response is too large")
                            out.write(buf, 0, n)
                            onProgress?.invoke(loaded, total)
                        }
                    }
                }
                val hs = StringBuilder()
                c.headerFields.forEach { (k, vs) ->
                    if (k != null && k.lowercase(Locale.ROOT) != "set-cookie") vs.forEach { hs.append(k).append(": ").append(it).append("\r\n") }
                }
                return Response(code, c.responseMessage ?: "", current.toString(), hs.toString(), c.contentType ?: "", out.toByteArray())
            } catch (e: SocketTimeoutException) {
                throw TimedOut()
            } finally {
                c.disconnect()
            }
        }
    }
}
