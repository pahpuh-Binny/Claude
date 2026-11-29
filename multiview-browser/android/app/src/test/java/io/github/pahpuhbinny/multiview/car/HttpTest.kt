package io.github.pahpuhbinny.multiview.car

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream

class HttpTest {

    private fun req(text: String) = Http.readRequest(ByteArrayInputStream(text.toByteArray(Charsets.ISO_8859_1)))

    private fun range(h: String?, size: Long): Any = Http.parseRange(h, size).let {
        when (it) {
            is RangeResult.Whole -> "whole"
            is RangeResult.Unsatisfiable -> "416"
            is RangeResult.Part -> "${it.start}-${it.end}"
        }
    }

    @Test
    fun readsARequest() {
        val r = req("GET /t/abc/report?id=a%20b&pos=5&flag HTTP/1.1\r\nHost: x\r\nRange: bytes=0-9\r\nX-Two:  spaced  \r\n\r\n")!!
        assertEquals("GET", r.method)
        assertEquals("/t/abc/report", r.path)
        assertEquals("a b", r.query["id"])
        assertEquals("5", r.query["pos"])
        assertEquals("", r.query["flag"])
        assertEquals("bytes=0-9", r.headers["range"])
        assertEquals("spaced", r.headers["x-two"])
    }

    @Test
    fun refusesNonsense() {
        assertNull(req(""))
        assertNull(req("GET /x HTTP/1.1\r\n"))                       // never finished
        assertNull(req("GET /x\r\n\r\n"))
        assertNull(req("GET /x FTP/1.0\r\n\r\n"))
        assertNull(req("GET x HTTP/1.1\r\n\r\n"))
        assertNull(req("GET http://evil.test/ HTTP/1.1\r\n\r\n"))
        assertNull(req("GET /x HTTP/1.1\r\nno colon here\r\n\r\n"))
        assertNull(req("GET /x?a=%zz HTTP/1.1\r\n\r\n"))
        assertNull(req("GET /" + "a".repeat(600) + " HTTP/1.1\r\n\r\n"))
        assertNull(req("GET /x HTTP/1.1\r\nX: " + "a".repeat(Http.MAX_HEADER_BYTES) + "\r\n\r\n"))
        assertNotNull(req("HEAD /x HTTP/1.0\r\n\r\n"))
    }

    @Test
    fun methodsAreUpperCased() {
        assertEquals("GET", req("get /x HTTP/1.1\r\n\r\n")!!.method)
    }

    @Test
    fun rangeTable() {
        val size = 1000L
        assertEquals("0-9", range("bytes=0-9", size))
        assertEquals("500-999", range("bytes=500-", size))
        assertEquals("990-999", range("bytes=-10", size))
        assertEquals("0-999", range("bytes=-5000", size))
        assertEquals("999-999", range("bytes=999-999", size))
        assertEquals("10-999", range("bytes=10-5000", size))
        assertEquals("0-9", range("BYTES=0-9", size))
        assertEquals("5-6", range(" bytes= 5 - 6 ", size))
        assertEquals("416", range("bytes=1000-", size))
        assertEquals("416", range("bytes=5000-6000", size))
        assertEquals("416", range("bytes=-0", size))
        assertEquals("416", range("bytes=0-", 0))
        assertEquals("416", range("bytes=-5", 0))
        assertEquals("whole", range(null, size))
        assertEquals("whole", range("bytes=9-3", size))
        assertEquals("whole", range("bytes=a-b", size))
        assertEquals("whole", range("bytes=1", size))
        assertEquals("whole", range("bytes=0-1,5-9", size))
        assertEquals("whole", range("pages=1-2", size))
        assertEquals("whole", range("bytes=-1--2", size))
        assertEquals("whole", range("bytes=0-9", -1))
    }

    @Test
    fun responsesAreWellFormed() {
        val out = ByteArrayOutputStream()
        Http.writeBody(out, 200, "text/plain", "hello".toByteArray())
        val text = out.toString("ISO-8859-1")
        assertTrue(text.startsWith("HTTP/1.1 200 OK\r\n"))
        assertTrue(text.contains("Content-Length: 5\r\n"))
        assertTrue(text.contains("Connection: close\r\n"))
        assertTrue(text.endsWith("\r\n\r\nhello"))
        val head = ByteArrayOutputStream()
        Http.writeBody(head, 200, "text/plain", "hello".toByteArray(), sendBody = false)
        assertTrue(head.toString("ISO-8859-1").endsWith("\r\n\r\n"))
    }

    @Test
    fun headerValuesCannotSplitTheResponse() {
        val out = ByteArrayOutputStream()
        Http.writeHead(out, 200, mapOf("X-Test" to "a\r\nInjected: yes"))
        assertTrue(!out.toString("ISO-8859-1").contains("\r\nInjected:"))
    }
}
