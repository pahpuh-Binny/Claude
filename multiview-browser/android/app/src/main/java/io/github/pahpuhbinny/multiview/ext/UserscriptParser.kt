package io.github.pahpuhbinny.multiview.ext

import java.security.MessageDigest

/** Reads the `// ==UserScript==` block at the top of a userscript. */
object UserscriptParser {

    class Meta(
        val name: String,
        val namespace: String,
        val version: String,
        val description: String,
        val author: String,
        val matches: List<String>,
        val includes: List<String>,
        val excludes: List<String>,
        val excludeMatches: List<String>,
        val requires: List<String>,
        val resources: List<Pair<String, String>>,
        val grants: List<String>,
        val connects: List<String>,
        val runAt: String,
        val noFrames: Boolean,
        val header: String,
    )

    private val block = Regex("""//[ \t]*==UserScript==[ \t]*\r?\n([\s\S]*?)//[ \t]*==/UserScript==""")
    private val line = Regex("""^\s*//\s*@([A-Za-z][A-Za-z0-9_-]*)(:[A-Za-z_-]+)?(?:[ \t]+(.*?))?\s*$""")
    private const val SCAN = 100_000
    private const val MAX_LIST = 200
    private const val MAX_VALUE = 2000

    fun looksLikeUserscript(text: String): Boolean = block.containsMatchIn(text.take(SCAN))

    /** Null when there is no metadata block. */
    fun parse(source: String): Meta? {
        val m = block.find(source.take(SCAN)) ?: return null
        val single = HashMap<String, String>()
        val multi = HashMap<String, MutableList<String>>()
        var noFrames = false
        for (raw in m.groupValues[1].lines()) {
            val l = line.matchEntire(raw) ?: continue
            // Translated names and descriptions (@name:de) aren't used.
            if (l.groupValues[2].isNotEmpty()) continue
            val key = l.groupValues[1].lowercase()
            val value = l.groupValues[3].trim().take(MAX_VALUE)
            when (key) {
                "noframes" -> noFrames = true
                "match", "include", "exclude", "exclude-match", "require", "resource", "grant", "connect" -> {
                    if (value.isNotEmpty()) multi.getOrPut(key) { ArrayList() }.let { if (it.size < MAX_LIST) it.add(value) }
                }
                else -> if (value.isNotEmpty() && key !in single) single[key] = value
            }
        }
        fun list(k: String) = multi[k] ?: emptyList()
        return Meta(
            name = single["name"] ?: "Unnamed script",
            namespace = single["namespace"] ?: "",
            version = single["version"] ?: "",
            description = single["description"] ?: "",
            author = single["author"] ?: "",
            matches = list("match"),
            includes = list("include"),
            excludes = list("exclude"),
            excludeMatches = list("exclude-match"),
            requires = list("require"),
            resources = list("resource").mapNotNull { r ->
                val parts = r.split(Regex("\\s+"), limit = 2)
                if (parts.size == 2 && parts[0].isNotEmpty() && parts[1].isNotEmpty()) parts[0] to parts[1] else null
            },
            grants = list("grant").mapNotNull(::canonicalGrant).distinct(),
            connects = list("connect").map { it.lowercase() }.distinct(),
            runAt = runAt(single["run-at"]),
            noFrames = noFrames,
            header = m.value.take(20_000),
        )
    }

    /** `GM_getValue`, `GM.getValue` and `getValue` all become `getvalue`. Returns null for "none" and window features. */
    fun canonicalGrant(raw: String): String? {
        var g = raw.trim()
        if (g.startsWith("GM_") || g.startsWith("GM.")) g = g.substring(3)
        g = g.lowercase()
        return when {
            g.isEmpty() || g == "none" || g == "unsafewindow" || g.startsWith("window.") -> null
            else -> g
        }
    }

    private fun runAt(v: String?): String = when (v?.lowercase()) {
        "document-start" -> "document-start"
        "document-body" -> "document-body"
        "document-end" -> "document-end"
        else -> "document-idle"
    }

    /** The same script (same @namespace and @name) always gets the same id, so reinstalling updates it. */
    fun idFor(namespace: String, name: String): String =
        "u" + sha256Hex("$namespace\n$name").take(16)

    fun sha256Hex(s: String): String =
        MessageDigest.getInstance("SHA-256").digest(s.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

    /** Plain-words description of what the grants allow. */
    fun describeGrants(grants: List<String>, connects: List<String>): List<String> {
        val out = ArrayList<String>()
        if ("xmlhttprequest" in grants) {
            out.add(
                if (connects.isEmpty()) "Contact other websites (none listed, so its requests will be refused)"
                else if ("*" in connects) "Contact ANY website"
                else "Contact: " + connects.take(6).joinToString(", ") + if (connects.size > 6) "…" else ""
            )
        }
        if (grants.any { it in setOf("setvalue", "getvalue", "deletevalue", "listvalues") }) out.add("Save its own settings on this phone")
        if ("opentab" in grants) out.add("Open new tabs")
        if ("setclipboard" in grants) out.add("Copy text to the clipboard")
        if ("notification" in grants) out.add("Show notifications")
        if ("registermenucommand" in grants) out.add("Add commands to the Multiview menu")
        if ("download" in grants) out.add("Ask to download files (Multiview blocks this)")
        return out
    }
}
