package io.github.pahpuhbinny.multiview.ext

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UtilTest {
    @Test
    fun globsOnlyTreatStarSpecially() {
        assertTrue(globMatches("img/*.png", "img/a.png"))
        assertTrue(globMatches("img/*", "img/deep/er/a.png"))
        assertTrue(globMatches("*", "anything/at/all"))
        assertTrue(globMatches("a.b", "a.b"))
        assertFalse("dots are literal", globMatches("a.b", "aXb"))
        assertFalse(globMatches("img/*.png", "img/a.jpg"))
        assertFalse(globMatches("img/*", "other/a.png"))
        assertFalse("regex characters are literal", globMatches("a+b", "aab"))
        assertTrue(globMatches("a(b)[c]", "a(b)[c]"))
    }

    @Test
    fun mimeTypesByExtension() {
        assertEquals("image/png", Mime.forPath("img/Icon.PNG"))
        assertEquals("text/javascript", Mime.forPath("a/b.js"))
        assertEquals("font/woff2", Mime.forPath("f.woff2"))
        assertEquals("application/octet-stream", Mime.forPath("noext"))
        assertEquals("application/octet-stream", Mime.forPath("x.unknown"))
    }

    @Test
    fun headersScriptsMayNotSet() {
        val h = ExtNet.cleanHeaders(
            linkedMapOf(
                "Cookie" to "a=b", "cookie2" to "x", "Host" to "evil", "Content-Length" to "1", "Sec-Fetch-Mode" to "x", "Proxy-Authorization" to "x",
                "X-Test" to "ok", "Authorization" to "Bearer t", "Bad\r\nName" to "v", "X-Split" to "a\r\nInjected: 1", "" to "empty", "Referer" to "https://a.test/",
            )
        )
        assertEquals(setOf("X-Test", "Authorization", "Referer"), h.keys)
    }
}
