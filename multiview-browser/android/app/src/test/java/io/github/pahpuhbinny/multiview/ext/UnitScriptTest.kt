package io.github.pahpuhbinny.multiview.ext

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class UnitScriptTest {

    private val tiny = "HEAD\n" + UnitScript.CODE_MARK + "\nTAIL var U = " + UnitScript.UNIT_MARK + ";"

    @Test
    fun putsCodeAndConfigInTheRightPlaces() {
        val cfg = JSONObject().put("name", "A \"quoted\" \$& name").put("n", 1)
        val s = UnitScript.build(tiny, cfg, "doStuff();")
        assertTrue(s.startsWith("HEAD\n\ndoStuff();\n\nTAIL var U = {"))
        val json = s.substringAfter("var U = ").removeSuffix(";")
        assertEquals("A \"quoted\" \$& name", JSONObject(json).getString("name"))
    }

    @Test
    fun codeContainingMarkersCannotInjectConfigOrBreakOut() {
        val code = "var a = '" + UnitScript.UNIT_MARK + "'; // " + UnitScript.CODE_MARK
        val s = UnitScript.build(tiny, JSONObject().put("k", "v"), code)
        // The config appears exactly once, after the code; the code is untouched.
        assertTrue(s.contains(code))
        assertEquals(1, s.split("\"k\":\"v\"").size - 1)
        assertTrue(s.indexOf(code) < s.indexOf("\"k\":\"v\""))
    }

    @Test
    fun theRealTemplateBuilds() {
        val template = File("src/main/assets/js/ext-unit.js").readText()
        assertEquals(1, template.split(UnitScript.CODE_MARK).size - 1)
        assertEquals(1, template.split(UnitScript.UNIT_MARK).size - 1)
        val ext = Extension(
            id = "u0123456789abcdef", kind = ExtKind.USERSCRIPT, name = "Test", secret = "s3cret", grants = listOf("getvalue"),
            header = "// ==UserScript==", version = "1", namespace = "ns",
        )
        val unit = ExtUnit(matches = listOf("https://a.test/*"), runAt = "document-start", allFrames = false)
        val cfg = UnitScript.config(ext, unit, "_bridge1", JSONObject().put("k", 1), listOf("a{}"), JSONObject())
        val s = UnitScript.build(template, cfg, "console.log('user code');")
        assertTrue(s.contains("console.log('user code');"))
        assertFalse(s.contains(UnitScript.UNIT_MARK))
        assertTrue(s.contains("\"secret\":\"s3cret\""))
        assertEquals("https://u0123456789abcdef.mvext.invalid/", cfg.getString("base"))
        assertEquals("userscript", cfg.getString("kind"))
        assertEquals(false, cfg.getBoolean("globQ"))
        assertEquals("document-start", cfg.getString("runAt"))
    }

    @Test
    fun chromeUnitsGetTheManifestAndMessages() {
        val ext = Extension(
            id = "c0123456789abcdef", kind = ExtKind.CHROME, name = "C", manifest = JSONObject().put("name", "C"),
            messages = JSONObject().put("hi", JSONObject().put("message", "Hi")),
        )
        val cfg = UnitScript.config(ext, ExtUnit(matches = listOf("<all_urls>")), "_b", JSONObject(), emptyList(), JSONObject())
        assertEquals("chrome", cfg.getString("kind"))
        assertEquals(true, cfg.getBoolean("globQ"))
        assertEquals("C", cfg.getJSONObject("manifest").getString("name"))
        assertEquals("Hi", cfg.getJSONObject("messages").getJSONObject("hi").getString("message"))
    }
}
