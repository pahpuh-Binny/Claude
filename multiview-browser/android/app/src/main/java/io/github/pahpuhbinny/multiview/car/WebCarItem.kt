package io.github.pahpuhbinny.multiview.car

import java.io.FilterInputStream
import java.io.IOException
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * A video file on a website, passed on to the car through the phone: the phone downloads it
 * (with the page's cookies, like the browser would) and hands the bytes on, so the car doesn't
 * need the site's logins or even its own internet. Only addresses you chose to send are ever
 * fetched, and every address (and redirect) goes through [policy] first.
 */
class WebCarItem(
    id: String,
    title: String,
    mime: String,
    durationMs: Long,
    width: Int,
    height: Int,
    private val url: String,
    private val userAgent: String,
    private val referer: String,
    /** The cookies to send to an address, or null. */
    private val cookies: (String) -> String?,
    /** A reason to refuse an address, or null to allow it. */
    private val policy: (URL) -> String?,
) : CarItem(id, title, mime, durationMs, width, height) {

    private val unknown = Long.MIN_VALUE
    private var cachedSize = unknown

    override fun size(): Long {
        synchronized(this) { if (cachedSize != unknown) return cachedSize }
        val s = probe()
        synchronized(this) { cachedSize = s }
        return s
    }

    /** Asks for the first byte only, to learn the total size without downloading anything. */
    private fun probe(): Long {
        val c = connect("bytes=0-0")
        try {
            return when (c.responseCode) {
                206 -> c.getHeaderField("Content-Range")?.substringAfterLast('/')?.trim()?.toLongOrNull() ?: -1L
                200 -> c.contentLengthLong.takeIf { it >= 0 } ?: -1L
                else -> throw IOException("The site answered HTTP ${c.responseCode}")
            }
        } finally {
            c.disconnect()
        }
    }

    override fun open(start: Long): InputStream {
        val c = connect(if (start > 0) "bytes=$start-" else null)
        try {
            val code = c.responseCode
            if (code != 200 && code != 206) throw IOException("The site answered HTTP $code")
            val input = c.inputStream
            // A site that ignores Range sends the whole file from the start: skip to where the car wants to be.
            if (code == 200 && start > 0) {
                var left = start
                val buf = ByteArray(32 * 1024)
                while (left > 0) {
                    val n = input.read(buf, 0, minOf(buf.size.toLong(), left).toInt())
                    if (n < 0) throw IOException("The video is shorter than expected")
                    left -= n
                }
            }
            return object : FilterInputStream(input) {
                override fun close() {
                    try {
                        super.close()
                    } finally {
                        c.disconnect()
                    }
                }
            }
        } catch (e: IOException) {
            c.disconnect()
            throw e
        }
    }

    private fun connect(range: String?): HttpURLConnection {
        var current = URL(url)
        var redirects = 0
        while (true) {
            policy(current)?.let { throw IOException(it) }
            val c = current.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 15_000
            c.readTimeout = 30_000
            c.setRequestProperty("User-Agent", userAgent)
            c.setRequestProperty("Accept", "*/*")
            if (referer.startsWith("http")) c.setRequestProperty("Referer", referer)
            cookies(current.toString())?.takeIf { it.isNotEmpty() }?.let { c.setRequestProperty("Cookie", it) }
            if (range != null) c.setRequestProperty("Range", range)
            val code = c.responseCode
            if (code in 300..399 && code != 304) {
                val loc = c.getHeaderField("Location")
                c.disconnect()
                if (loc == null || ++redirects > 5) throw IOException("Too many redirects")
                current = URL(current, loc)
                continue
            }
            return c
        }
    }
}
