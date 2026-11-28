package io.github.pahpuhbinny.multiview.ext

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class ExtensionStoreTest {

    @get:Rule
    val tmp = TemporaryFolder()

    private fun ext(id: String = "u0123456789abcdef") = Extension(
        id = id, kind = ExtKind.USERSCRIPT, name = "Thing", version = "2", description = "d", author = "a", enabled = true,
        installedAt = 123L, sourceUrl = "https://x.test/t.user.js", secret = "abc", grants = listOf("getvalue", "xmlhttprequest"),
        connects = listOf("api.test"),
        units = listOf(ExtUnit(matches = listOf("https://a.test/*"), includes = listOf("*b*"), excludes = listOf("*c*"), runAt = "document-end", allFrames = false, js = listOf("main.user.js"))),
        resources = mapOf("logo" to ExtResource("resource/0", "image/png")),
        manifest = JSONObject().put("a", 1), warnings = listOf("w"), header = "hdr", namespace = "ns",
    )

    @Test
    fun savesLoadsAndRemoves() {
        val store = ExtensionStore(tmp.newFolder("exts"))
        store.save(ext())
        store.save(ext("c0123456789abcdee").copy(name = "Another", kind = ExtKind.CHROME))
        val all = store.list()
        assertEquals(listOf("Another", "Thing"), all.map { it.name })
        val back = store.get("u0123456789abcdef")!!
        assertEquals(ext().toJson().toString(), back.toJson().toString())
        assertEquals(listOf("api.test"), back.connects)
        assertEquals("image/png", back.resources["logo"]!!.mime)
        store.remove("u0123456789abcdef")
        assertNull(store.get("u0123456789abcdef"))
        assertEquals(1, store.list().size)
    }

    @Test
    fun ignoresBrokenFoldersAndBadIds() {
        val root = tmp.newFolder("exts2")
        val store = ExtensionStore(root)
        File(root, "u0123456789abcdef").mkdirs()
        File(root, "u0123456789abcdef/ext.json").writeText("{not json")
        File(root, "not-an-id").mkdirs()
        assertEquals(0, store.list().size)
        assertNull(store.get("../x"))
        assertFalse(ExtensionStore.validId("../etc"))
        assertFalse(ExtensionStore.validId("u0123456789ABCDEF"))
        assertTrue(ExtensionStore.validId("c0123456789abcdef"))
    }

    @Test
    fun readsOnlyFilesInsideItsFolder() {
        val store = ExtensionStore(tmp.newFolder("exts3"))
        val id = "u0123456789abcdef"
        store.save(ext())
        File(store.filesDir(id), "js").mkdirs()
        File(store.filesDir(id), "js/a.js").writeText("code")
        File(store.dir(id), "ext.json.secret").writeText("nope")
        assertEquals("code", store.readText(id, "js/a.js"))
        assertNull(store.readText(id, "../ext.json"))
        assertNull(store.readText(id, "js/../../ext.json"))
        assertNull(store.readText(id, "/etc/passwd"))
        assertNull(store.readText(id, "missing.js"))
    }

    @Test
    fun savesValuesWithLimits() {
        val store = ExtensionStore(tmp.newFolder("exts4"))
        val id = "u0123456789abcdef"
        store.save(ext())
        assertTrue(store.setValue(id, "a", "1"))
        assertTrue(store.setValue(id, "o", "{\"x\":[1,2,{\"y\":\"z\"}]}"))
        assertTrue(store.setValue(id, "s", "\"text\""))
        val v = store.values(id)
        assertEquals(1, v.getInt("a"))
        assertEquals("z", v.getJSONObject("o").getJSONArray("x").getJSONObject(2).getString("y"))
        assertEquals("text", v.getString("s"))
        assertTrue(store.setValue(id, "a", null))
        assertFalse(store.values(id).has("a"))
        // Refused: not JSON, oversized value, empty or huge key.
        assertFalse(store.setValue(id, "bad", "{nope"))
        assertFalse(store.setValue(id, "big", "\"" + "x".repeat(ExtensionStore.MAX_VALUE_BYTES) + "\""))
        assertFalse(store.setValue(id, "", "1"))
        assertFalse(store.setValue(id, "k".repeat(ExtensionStore.MAX_KEY_LENGTH + 1), "1"))
        assertFalse(store.values(id).has("bad"))
        store.clearValues(id)
        assertEquals(0, store.values(id).length())
    }

    @Test
    fun stopsRunawayStorage() {
        val store = ExtensionStore(tmp.newFolder("exts5"))
        val id = "u0123456789abcdef"
        store.save(ext())
        val chunk = "\"" + "y".repeat(200_000) + "\""
        var accepted = 0
        for (i in 0 until 10) if (store.setValue(id, "k$i", chunk)) accepted++
        assertTrue("storage should be capped, accepted $accepted", accepted in 1..5)
        assertNotNull(store.values(id))
    }

    @Test
    fun secretsAreRandom() {
        val a = ExtensionStore.newSecret()
        assertEquals(32, a.length)
        assertFalse(a == ExtensionStore.newSecret())
    }
}
