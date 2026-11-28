package io.github.pahpuhbinny.multiview.ext

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UserscriptParserTest {

    private val sample = """
        // ==UserScript==
        // @name         Video Helper
        // @name:de      Video-Helfer
        // @namespace    https://example.com/scripts
        // @version      1.2.3
        // @description  Makes videos better
        // @author       Someone
        // @match        https://*.example.com/*
        // @match        *://video.test/watch*
        // @include      /^https?:\/\/foo\.test\/.*/
        // @exclude      https://example.com/private/*
        // @exclude-match https://example.com/admin/*
        // @require      https://cdn.example.com/lib.js#sha256=abc
        // @resource     logo https://cdn.example.com/logo.png
        // @grant        GM_getValue
        // @grant        GM.setValue
        // @grant        GM_xmlhttpRequest
        // @grant        unsafeWindow
        // @grant        window.close
        // @connect      api.example.com
        // @connect      *.CDN.example.com
        // @run-at       document-start
        // @noframes
        // ==/UserScript==
        console.log('hi');
    """.trimIndent()

    @Test
    fun readsEveryField() {
        val m = UserscriptParser.parse(sample)!!
        assertEquals("Video Helper", m.name)
        assertEquals("https://example.com/scripts", m.namespace)
        assertEquals("1.2.3", m.version)
        assertEquals("Makes videos better", m.description)
        assertEquals("Someone", m.author)
        assertEquals(listOf("https://*.example.com/*", "*://video.test/watch*"), m.matches)
        assertEquals(listOf("/^https?:\\/\\/foo\\.test\\/.*/"), m.includes)
        assertEquals(listOf("https://example.com/private/*"), m.excludes)
        assertEquals(listOf("https://example.com/admin/*"), m.excludeMatches)
        assertEquals(listOf("https://cdn.example.com/lib.js#sha256=abc"), m.requires)
        assertEquals(listOf("logo" to "https://cdn.example.com/logo.png"), m.resources)
        assertEquals("document-start", m.runAt)
        assertTrue(m.noFrames)
        assertTrue(m.header.startsWith("// ==UserScript=="))
    }

    @Test
    fun normalisesGrantsAndConnects() {
        val m = UserscriptParser.parse(sample)!!
        assertEquals(listOf("getvalue", "setvalue", "xmlhttprequest"), m.grants)
        assertEquals(listOf("api.example.com", "*.cdn.example.com"), m.connects)
    }

    @Test
    fun grantNoneMeansNoGrants() {
        val m = UserscriptParser.parse("// ==UserScript==\n// @name X\n// @grant none\n// ==/UserScript==\n")!!
        assertEquals(emptyList<String>(), m.grants)
        assertEquals("document-idle", m.runAt)
        assertFalse(m.noFrames)
    }

    @Test
    fun withoutAHeaderItIsNotAUserscript() {
        assertNull(UserscriptParser.parse("console.log('plain script');"))
        assertFalse(UserscriptParser.looksLikeUserscript("{\"manifest_version\":3}"))
        assertTrue(UserscriptParser.looksLikeUserscript(sample))
    }

    @Test
    fun usesDefaultsForMissingFields() {
        val m = UserscriptParser.parse("// ==UserScript==\n// @match *://*/*\n// ==/UserScript==")!!
        assertEquals("Unnamed script", m.name)
        assertEquals("", m.version)
        assertEquals(listOf("*://*/*"), m.matches)
    }

    @Test
    fun unknownRunAtFallsBackToIdle() {
        val m = UserscriptParser.parse("// ==UserScript==\n// @run-at context-menu\n// ==/UserScript==")!!
        assertEquals("document-idle", m.runAt)
    }

    @Test
    fun handlesWindowsLineEndings() {
        val m = UserscriptParser.parse("// ==UserScript==\r\n// @name  CRLF\r\n// @match https://a.test/*\r\n// ==/UserScript==\r\ncode();")!!
        assertEquals("CRLF", m.name)
        assertEquals(listOf("https://a.test/*"), m.matches)
    }

    @Test
    fun sameNameAndNamespaceMeansSameId() {
        val a = UserscriptParser.idFor("ns", "Name")
        assertEquals(a, UserscriptParser.idFor("ns", "Name"))
        assertNotEquals(a, UserscriptParser.idFor("ns", "Other"))
        assertNotEquals(a, UserscriptParser.idFor("other", "Name"))
        assertTrue(ExtensionStore.validId(a))
    }

    @Test
    fun describesWhatTheGrantsAllow() {
        val d = UserscriptParser.describeGrants(listOf("xmlhttprequest", "opentab", "setvalue"), listOf("api.example.com"))
        assertTrue(d.any { it.startsWith("Contact: api.example.com") })
        assertTrue(d.contains("Open new tabs"))
        assertTrue(d.any { it.contains("Save its own settings") })
        assertTrue(UserscriptParser.describeGrants(listOf("xmlhttprequest"), listOf("*")).any { it.contains("ANY website") })
        assertTrue(UserscriptParser.describeGrants(listOf("xmlhttprequest"), emptyList()).any { it.contains("refused") })
        assertEquals(emptyList<String>(), UserscriptParser.describeGrants(emptyList(), emptyList()))
    }

    @Test
    fun capsHugeLists() {
        val sb = StringBuilder("// ==UserScript==\n")
        repeat(1000) { sb.append("// @match https://a$it.test/*\n") }
        sb.append("// ==/UserScript==")
        assertNotNull(UserscriptParser.parse(sb.toString()))
        assertEquals(200, UserscriptParser.parse(sb.toString())!!.matches.size)
    }
}
