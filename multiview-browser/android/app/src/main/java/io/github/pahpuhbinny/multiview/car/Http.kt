package io.github.pahpuhbinny.multiview.car

import java.io.InputStream
import java.io.OutputStream
import java.net.URLDecoder

class HttpRequest(
    val method: String,
    val path: String,
    val query: Map<String, String>,
    /** Header names in lower case. */
    val headers: Map<String, String>,
)

sealed class RangeResult {
    /** No usable Range header: send everything. */
    object Whole : RangeResult()

    /** Send bytes [start] to [end], both included. */
    class Part(val start: Long, val end: Long) : RangeResult()

    object Unsatisfiable : RangeResult()
}

/** Just enough HTTP for a car to fetch videos: GET and HEAD, one request per connection. */
object Http {

    const val MAX_HEADER_BYTES = 16 * 1024
    private const val MAX_HEADERS = 100
    private const val MAX_QUERY_PARAMS = 20
    private const val MAX_PATH = 512

    /** Reads one request's header block. Null if the client sent nothing, too much, or something that isn't HTTP. */
    fun readRequest(input: InputStream): HttpRequest? {
        val buf = ByteArray(MAX_HEADER_BYTES)
        var n = 0
        var complete = false
        while (n < buf.size) {
            val b = input.read()
            if (b < 0) return null
            buf[n++] = b.toByte()
            if (n >= 4 && buf[n - 1] == '\n'.code.toByte() && buf[n - 2] == '\r'.code.toByte() &&
                buf[n - 3] == '\n'.code.toByte() && buf[n - 4] == '\r'.code.toByte()
            ) {
                complete = true
                break
            }
        }
        if (!complete) return null
        val lines = String(buf, 0, n, Charsets.ISO_8859_1).split("\r\n")
        val first = lines[0].split(' ')
        if (first.size != 3 || !first[2].startsWith("HTTP/1.")) return null
        val target = first[1]
        if (!target.startsWith("/") || target.length > MAX_PATH) return null
        val q = target.indexOf('?')
        val path = if (q < 0) target else target.substring(0, q)
        val query = LinkedHashMap<String, String>()
        if (q >= 0) {
            for (pair in target.substring(q + 1).split('&').take(MAX_QUERY_PARAMS)) {
                if (pair.isEmpty()) continue
                val eq = pair.indexOf('=')
                try {
                    val k = URLDecoder.decode(if (eq < 0) pair else pair.substring(0, eq), "UTF-8")
                    val v = if (eq < 0) "" else URLDecoder.decode(pair.substring(eq + 1), "UTF-8")
                    query[k] = v
                } catch (e: IllegalArgumentException) {
                    return null
                }
            }
        }
        val headers = LinkedHashMap<String, String>()
        for (line in lines.drop(1)) {
            if (line.isEmpty()) continue
            val c = line.indexOf(':')
            if (c <= 0) return null
            if (headers.size >= MAX_HEADERS) return null
            headers[line.substring(0, c).trim().lowercase()] = line.substring(c + 1).trim()
        }
        return HttpRequest(first[0].uppercase(), path, query, headers)
    }

    /**
     * Works out which bytes a Range header asks for. Ranges we don't understand, and several
     * ranges at once, are ignored (the whole file is sent), as HTTP allows.
     */
    fun parseRange(header: String?, size: Long): RangeResult {
        if (header == null || size < 0) return RangeResult.Whole
        val h = header.trim()
        if (!h.startsWith("bytes=", ignoreCase = true)) return RangeResult.Whole
        val spec = h.substring(6).trim()
        if (spec.contains(',')) return RangeResult.Whole
        val dash = spec.indexOf('-')
        if (dash < 0) return RangeResult.Whole
        val a = spec.substring(0, dash).trim()
        val b = spec.substring(dash + 1).trim()
        if (a.isEmpty()) {
            // "the last N bytes"
            val n = b.toLongOrNull() ?: return RangeResult.Whole
            if (n <= 0 || size == 0L) return RangeResult.Unsatisfiable
            return RangeResult.Part(maxOf(0L, size - n), size - 1)
        }
        val start = a.toLongOrNull() ?: return RangeResult.Whole
        if (start < 0) return RangeResult.Whole
        if (start >= size) return RangeResult.Unsatisfiable
        val end = if (b.isEmpty()) size - 1 else (b.toLongOrNull() ?: return RangeResult.Whole)
        if (end < start) return RangeResult.Whole
        return RangeResult.Part(start, minOf(end, size - 1))
    }

    private val reasons = mapOf(
        200 to "OK", 206 to "Partial Content", 400 to "Bad Request", 403 to "Forbidden", 404 to "Not Found",
        405 to "Method Not Allowed", 416 to "Range Not Satisfiable", 429 to "Too Many Requests",
        500 to "Internal Server Error", 502 to "Bad Gateway", 503 to "Service Unavailable",
    )

    /** Writes the status line and headers (not the body). Always closes the connection afterwards. */
    fun writeHead(out: OutputStream, status: Int, headers: Map<String, String>) {
        val sb = StringBuilder("HTTP/1.1 ").append(status).append(' ').append(reasons[status] ?: "Status").append("\r\n")
        for ((k, v) in headers) sb.append(k).append(": ").append(v.replace("\r", " ").replace("\n", " ")).append("\r\n")
        sb.append("Connection: close\r\nCache-Control: no-store\r\nServer: Multiview\r\n\r\n")
        out.write(sb.toString().toByteArray(Charsets.ISO_8859_1))
    }

    fun writeBody(out: OutputStream, status: Int, contentType: String, body: ByteArray, sendBody: Boolean = true) {
        writeHead(out, status, mapOf("Content-Type" to contentType, "Content-Length" to body.size.toString()))
        if (sendBody) out.write(body)
    }
}
