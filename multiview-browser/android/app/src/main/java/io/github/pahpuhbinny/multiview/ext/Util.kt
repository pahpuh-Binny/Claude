package io.github.pahpuhbinny.multiview.ext

import java.util.Locale

/** `*` matches any run of characters; everything else must match exactly. */
fun globMatches(glob: String, text: String): Boolean {
    val re = StringBuilder("^")
    for (c in glob) re.append(if (c == '*') ".*" else Regex.escape(c.toString()))
    return Regex(re.append("$").toString()).matches(text)
}

object Mime {
    private val byExt = mapOf(
        "js" to "text/javascript", "mjs" to "text/javascript", "css" to "text/css", "html" to "text/html", "htm" to "text/html",
        "json" to "application/json", "txt" to "text/plain", "png" to "image/png", "jpg" to "image/jpeg", "jpeg" to "image/jpeg",
        "gif" to "image/gif", "webp" to "image/webp", "svg" to "image/svg+xml", "ico" to "image/x-icon", "woff" to "font/woff",
        "woff2" to "font/woff2", "ttf" to "font/ttf", "otf" to "font/otf", "mp3" to "audio/mpeg", "ogg" to "audio/ogg",
        "wav" to "audio/wav", "mp4" to "video/mp4", "webm" to "video/webm", "wasm" to "application/wasm",
    )

    fun forPath(path: String): String =
        byExt[path.substringAfterLast('.', "").lowercase(Locale.ROOT)] ?: "application/octet-stream"
}
