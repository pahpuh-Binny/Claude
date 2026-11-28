package io.github.pahpuhbinny.multiview.ext

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Base64
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * Installs sample extensions the way the app does, builds their page scripts with the real code,
 * and writes them to build/ext-samples so the Chromium tests (tests/page-script/ext-e2e.js) can run
 * exactly what the phone would run.
 */
class ExtensionSamplesTest {

    @get:Rule
    val tmp = TemporaryFolder()

    private val template = File("src/main/assets/js/ext-unit.js").readText()
    private val outDir = File("build/ext-samples")

    private fun zip(vararg entries: Pair<String, String>): ByteArray {
        val bos = ByteArrayOutputStream()
        ZipOutputStream(bos).use { z ->
            for ((name, text) in entries) {
                z.putNextEntry(ZipEntry(name))
                z.write(text.toByteArray())
                z.closeEntry()
            }
        }
        return bos.toByteArray()
    }

    /** Installs a userscript into [store] like ExtensionManager.commit does (libraries and resources given as text). */
    private fun installUserscript(store: ExtensionStore, source: String, libs: List<String>, resources: List<ByteArray>): Extension {
        val meta = UserscriptParser.parse(source)!!
        val id = UserscriptParser.idFor(meta.namespace, meta.name)
        val ext = Extension(
            id = id, kind = ExtKind.USERSCRIPT, name = meta.name, version = meta.version, description = meta.description, author = meta.author,
            secret = "secret-$id", grants = meta.grants, connects = meta.connects, header = meta.header, namespace = meta.namespace,
            units = listOf(
                ExtUnit(
                    matches = meta.matches, excludeMatches = meta.excludeMatches, includes = meta.includes, excludes = meta.excludes,
                    runAt = meta.runAt, allFrames = !meta.noFrames, js = libs.indices.map { "require/$it.js" } + "main.user.js",
                )
            ),
            resources = meta.resources.withIndex().associate { (i, r) -> r.first to ExtResource("resource/$i", "text/plain") },
        )
        store.save(ext)
        File(store.filesDir(id), "require").mkdirs()
        File(store.filesDir(id), "resource").mkdirs()
        File(store.filesDir(id), "main.user.js").writeText(source)
        libs.forEachIndexed { i, l -> File(store.filesDir(id), "require/$i.js").writeText(l) }
        resources.forEachIndexed { i, r -> File(store.filesDir(id), "resource/$i").writeBytes(r) }
        return ext
    }

    @Test
    fun writesSamplesForTheBrowserTests() {
        val store = ExtensionStore(tmp.newFolder("store"))
        val b64 = { b: ByteArray -> Base64.getEncoder().encodeToString(b) }

        // 1. A userscript with a library, a resource, saved values and every kind of grant.
        val user = installUserscript(
            store,
            """
            // ==UserScript==
            // @name         Sample userscript
            // @namespace    https://example.test/
            // @version      1.0
            // @match        *://127.0.0.1/*
            // @exclude      *://127.0.0.1:*/excluded/*
            // @require      https://example.test/lib.js
            // @resource     greeting https://example.test/greeting.txt
            // @grant        GM_getValue
            // @grant        GM_setValue
            // @grant        GM_addStyle
            // @grant        GM_getResourceText
            // @grant        GM_registerMenuCommand
            // @grant        GM_xmlhttpRequest
            // @connect      api.example.test
            // @run-at       document-end
            // ==/UserScript==
            (function () {
              var o = window.__e2e = window.__e2e || {};
              o.lib = typeof libHelper === 'function' ? libHelper(2) : 'no lib';
              o.saved = GM_getValue('visits', 0);
              GM_setValue('visits', o.saved + 1);
              o.greeting = GM_getResourceText('greeting');
              o.name = GM_info.script.name;
              o.version = GM_info.script.version;
              GM_addStyle('#t { outline: 2px solid rgb(4, 5, 6); }');
              GM_registerMenuCommand('Say hi', function () { o.menu = 'hi'; });
              GM_xmlhttpRequest({ url: 'https://api.example.test/data', onload: function (r) { o.net = r.responseText; } });
            })();
            """.trimIndent(),
            libs = listOf("function libHelper(n) { return n * 21; }"),
            resources = listOf("Hello from a resource — ünïcödé ✓".toByteArray()),
        )
        store.setValue(user.id, "visits", "41")

        // 2. A Chrome-style extension, unpacked and parsed like the app does.
        val pkg = zip(
            "my-extension/manifest.json" to """
                {"manifest_version":3,"name":"__MSG_extName__","version":"3.1","default_locale":"en",
                 "content_scripts":[{"matches":["*://127.0.0.1/*"],"js":["a.js","b.js"],"css":["s.css"],"run_at":"document_start"}],
                 "permissions":["storage"],"web_accessible_resources":[{"resources":["img/*"],"matches":["<all_urls>"]}],
                 "background":{"service_worker":"bg.js"}}""".trimIndent(),
            "my-extension/_locales/en/messages.json" to """{"extName":{"message":"Sample extension"},"greet":{"message":"Hello, ${'$'}1!"}}""",
            "my-extension/a.js" to "var shared = 'from a';",
            "my-extension/b.js" to """
                window.__e2e = window.__e2e || {};
                window.__e2e.chromeShared = shared;
                window.__e2e.chromeUrl = chrome.runtime.getURL('img/icon.png');
                window.__e2e.chromeGreeting = chrome.i18n.getMessage('greet', ['World']);
                chrome.storage.local.get({ count: 0 }, function (r) {
                  window.__e2e.chromeCount = r.count;
                  chrome.storage.local.set({ count: r.count + 1 });
                });
            """.trimIndent(),
            "my-extension/s.css" to "body { border-top: 5px solid rgb(7, 8, 9); }",
            "my-extension/img/icon.png" to "png-bytes",
        )
        val staged = tmp.newFolder("chrome")
        val zipBytes = Archive.zipBytes(pkg)
        val prefix = Archive.manifestPrefix(zipBytes)!!
        Archive.extract(zipBytes, staged, prefix)
        val chromeFiles = object : ChromeManifest.Files {
            override fun exists(path: String) = File(staged, path).isFile
            override fun readText(path: String) = File(staged, path).takeIf { it.isFile }?.readText()
        }
        val chrome = ChromeManifest.parse(File(staged, "manifest.json").readText(), chromeFiles, "").copy(secret = "secret-chrome")
        assertEquals("Sample extension", chrome.name)
        assertTrue(chrome.unsupported.any { it.contains("background") })
        store.save(chrome)
        staged.copyRecursively(store.filesDir(chrome.id), overwrite = true)
        store.setValue(chrome.id, "local/count", "7")

        // 3. Text that could break out of a string or a comment if it weren't escaped.
        val nasty = "He said \"hi\" \\ \$& \${x} </script> /* */ ' emoji 😀"
        val tricky = installUserscript(
            store,
            "// ==UserScript==\n// @name  Tricky ${nasty.replace("\n", " ")}\n// @namespace https://tricky.test/\n// @match *://127.0.0.1/*\n// @run-at document-start\n// ==/UserScript==\nwindow.__e2e = window.__e2e || {}; window.__e2e.trickyRan = true;",
            libs = emptyList(), resources = emptyList(),
        )

        // 3b. The same for an extension, whose name only travels inside the script's settings (so line separators are fine).
        val oddPkg = zip(
            "manifest.json" to "{\"manifest_version\":3,\"name\":\"Odd \\u2028 \\u2029 </script> \\\"q\\\" $& name\",\"version\":\"1\"," +
                "\"content_scripts\":[{\"matches\":[\"*://127.0.0.1/*\"],\"js\":[\"t.js\"],\"run_at\":\"document_start\"}]}",
            "t.js" to "window.__e2e = window.__e2e || {}; window.__e2e.oddRan = true;",
        )
        val oddDir = tmp.newFolder("odd")
        Archive.extract(Archive.zipBytes(oddPkg), oddDir)
        val oddFiles = object : ChromeManifest.Files {
            override fun exists(path: String) = File(oddDir, path).isFile
            override fun readText(path: String) = File(oddDir, path).takeIf { it.isFile }?.readText()
        }
        val odd = ChromeManifest.parse(File(oddDir, "manifest.json").readText(), oddFiles, "").copy(secret = "secret-odd")
        assertTrue(odd.name.contains('\u2028') && odd.name.contains('\u2029'))
        store.save(odd)
        oddDir.copyRecursively(store.filesDir(odd.id), overwrite = true)

        // 4. A script with a syntax error must not stop anything else.
        val broken = installUserscript(
            store,
            "// ==UserScript==\n// @name Broken\n// @namespace https://broken.test/\n// @match *://127.0.0.1/*\n// ==/UserScript==\nthis is ( not javascript",
            libs = emptyList(), resources = emptyList(),
        )

        val exts = store.list()
        assertEquals(5, exts.size)
        val result = ScriptAssembler.assemble(template, exts, store, "_samplebridge", b64)
        assertEquals(emptyMap<String, String>(), result.errors)

        outDir.deleteRecursively()
        outDir.mkdirs()
        val index = JSONArray()
        // assemble() works through extensions in name order; rebuild per extension to know which file is whose.
        for (e in exts) {
            val one = ScriptAssembler.assemble(template, listOf(e), store, "_samplebridge", b64).scripts
            assertEquals(e.units.size, one.size)
            one.forEachIndexed { i, script ->
                val file = "${e.id}-$i.js"
                File(outDir, file).writeText(script)
                index.put(JSONObject().put("file", file).put("id", e.id).put("name", e.name).put("secret", e.secret).put("kind", e.kind.name))
            }
        }
        File(outDir, "samples.json").writeText(
            JSONObject().put("bridge", "_samplebridge").put("scripts", index)
                .put("userId", user.id).put("chromeId", chrome.id).put("trickyId", tricky.id).put("brokenId", broken.id).put("oddId", odd.id).toString()
        )
        assertTrue(File(outDir, "samples.json").isFile)
    }

    @Test
    fun disabledAndOversizedScriptsAreSkipped() {
        val store = ExtensionStore(tmp.newFolder("store2"))
        val a = installUserscript(store, "// ==UserScript==\n// @name A\n// @match <all_urls>\n// ==/UserScript==\n1;", emptyList(), emptyList())
        val b = installUserscript(store, "// ==UserScript==\n// @name B\n// @match <all_urls>\n// ==/UserScript==\n2;", emptyList(), emptyList())
        store.save(b.copy(enabled = false))
        val r = ScriptAssembler.assemble(template, store.list(), store, "_b") { Base64.getEncoder().encodeToString(it) }
        assertEquals(1, r.scripts.size)
        assertTrue(r.scripts[0].contains("\"name\":\"A\""))
        assertEquals(a.id, store.list().first { it.name == "A" }.id)
        // An oversized script is refused with a reason.
        val big = installUserscript(store, "// ==UserScript==\n// @name Big\n// @match <all_urls>\n// ==/UserScript==\n", emptyList(), emptyList())
        File(store.filesDir(big.id), "main.user.js").writeText("x".repeat(ScriptAssembler.MAX_UNIT_CODE + 10))
        val r2 = ScriptAssembler.assemble(template, store.list(), store, "_b") { Base64.getEncoder().encodeToString(it) }
        assertTrue(r2.errors[big.id]!!.contains("too large"))
    }
}
