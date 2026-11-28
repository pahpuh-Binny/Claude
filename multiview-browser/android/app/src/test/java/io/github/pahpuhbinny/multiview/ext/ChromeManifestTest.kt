package io.github.pahpuhbinny.multiview.ext

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class ChromeManifestTest {

    private class Fake(val files: Map<String, String>) : ChromeManifest.Files {
        override fun exists(path: String) = path in files
        override fun readText(path: String) = files[path]
    }

    private fun parse(manifest: String, files: Map<String, String> = emptyMap()) =
        ChromeManifest.parse(manifest, Fake(files), "https://example.com/x.crx")

    private val basic = """
        {
          "manifest_version": 3, "name": "Speed Keys", "version": "2.0", "description": "Faster videos", "author": "A. Dev",
          "content_scripts": [
            { "matches": ["https://*.video.test/*", "*://other.test/watch*"], "exclude_matches": ["https://video.test/admin/*"],
              "js": ["lib.js", "main.js"], "css": ["style.css"], "run_at": "document_start", "all_frames": true,
              "include_globs": ["*watch*"], "exclude_globs": ["*embed*"] },
            { "matches": ["<all_urls>"], "js": ["other.js"] }
          ],
          "permissions": ["storage", "activeTab"], "host_permissions": ["https://*.video.test/*"],
          "web_accessible_resources": [{ "resources": ["img/*.png"], "matches": ["<all_urls>"] }]
        }""".trimIndent()
    private val files = mapOf("lib.js" to "", "main.js" to "", "style.css" to "", "other.js" to "")

    @Test
    fun mapsContentScripts() {
        val e = parse(basic, files)
        assertEquals(ExtKind.CHROME, e.kind)
        assertEquals("Speed Keys", e.name)
        assertEquals("2.0", e.version)
        assertEquals("A. Dev", e.author)
        assertEquals(2, e.units.size)
        val u = e.units[0]
        assertEquals(listOf("https://*.video.test/*", "*://other.test/watch*"), u.matches)
        assertEquals(listOf("https://video.test/admin/*"), u.excludeMatches)
        assertEquals(listOf("*embed*"), u.excludes)
        assertEquals(listOf("*watch*"), u.includeGlobs)
        assertEquals(listOf("lib.js", "main.js"), u.js)
        assertEquals(listOf("style.css"), u.css)
        assertEquals("document-start", u.runAt)
        assertTrue(u.allFrames)
        // Defaults: idle, top page only.
        assertEquals("document-idle", e.units[1].runAt)
        assertFalse(e.units[1].allFrames)
    }

    @Test
    fun keepsPermissionsAndWebAccessibleFiles() {
        val e = parse(basic, files)
        assertEquals(listOf("storage", "activeTab", "https://*.video.test/*"), e.permissions)
        assertEquals(listOf("img/*.png"), e.webAccessible)
        assertTrue(e.unsupported.isEmpty())
        assertTrue(ExtensionStore.validId(e.id))
    }

    @Test
    fun readsOlderWebAccessibleList() {
        val e = parse(
            """{"manifest_version":2,"name":"Old","content_scripts":[{"matches":["<all_urls>"],"js":["a.js"]}],
               "web_accessible_resources":["x.png","css/*"]}""", mapOf("a.js" to "")
        )
        assertEquals(listOf("x.png", "css/*"), e.webAccessible)
    }

    @Test
    fun saysWhatItCannotRun() {
        val e = parse(
            """{"manifest_version":3,"name":"Big","content_scripts":[{"matches":["<all_urls>"],"js":["a.js"]}],
               "background":{"service_worker":"bg.js"},"action":{"default_popup":"p.html"},"options_ui":{"page":"o.html"},
               "permissions":["tabs","webRequest","storage","cookies"],"commands":{"x":{}}}""", mapOf("a.js" to "")
        )
        assertTrue(e.unsupported.any { it.contains("background") })
        assertTrue(e.unsupported.any { it.contains("popup") })
        assertTrue(e.unsupported.any { it.contains("settings page") })
        assertTrue(e.unsupported.any { it.contains("keyboard shortcuts") })
        val apis = e.unsupported.first { it.contains("Browser features") }
        assertTrue(apis.contains("tabs") && apis.contains("webRequest") && apis.contains("cookies") && !apis.contains("storage"))
    }

    @Test
    fun translatesNamesFromTheDefaultLocale() {
        val e = parse(
            """{"manifest_version":3,"name":"__MSG_extName__","description":"__MSG_extDesc__","default_locale":"en",
               "content_scripts":[{"matches":["<all_urls>"],"js":["a.js"]}]}""",
            mapOf("a.js" to "", "_locales/en/messages.json" to """{"extName":{"message":"Nice Name"},"EXTDESC":{"message":"Nice description"},"hello":{"message":"Hi"}}""")
        )
        assertEquals("Nice Name", e.name)
        assertEquals("Nice description", e.description)
        assertEquals("Hi", e.messages!!.getJSONObject("hello").getString("message"))
    }

    @Test
    fun skipsMissingAndUnsafeFiles() {
        val e = parse(
            """{"manifest_version":3,"name":"X","content_scripts":[{"matches":["<all_urls>"],"js":["ok.js","gone.js","../evil.js","/abs/../../x.js"]}]}""",
            mapOf("ok.js" to "")
        )
        assertEquals(listOf("ok.js"), e.units[0].js)
        assertTrue(e.warnings.any { it.contains("gone.js") })
    }

    @Test
    fun refusesExtensionsWithNothingToRunInPages() {
        try {
            parse("""{"manifest_version":3,"name":"Popup only","action":{"default_popup":"p.html"}}""")
            fail("should have been refused")
        } catch (e: ExtensionException) {
            assertTrue(e.message!!.contains("content scripts"))
        }
    }

    @Test
    fun refusesUnknownManifestVersionsAndBrokenJson() {
        for (bad in listOf("""{"manifest_version":1,"name":"x"}""", "not json", """{"name":"x"}""")) {
            try {
                parse(bad)
                fail("should have been refused: $bad")
            } catch (e: ExtensionException) {
                // expected
            }
        }
    }

    @Test
    fun sameExtensionAlwaysGetsTheSameId() {
        assertEquals(parse(basic, files).id, parse(basic.replace("2.0", "2.1"), files).id)
    }
}
