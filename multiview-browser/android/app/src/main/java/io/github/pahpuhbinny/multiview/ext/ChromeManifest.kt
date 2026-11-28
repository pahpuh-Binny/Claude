package io.github.pahpuhbinny.multiview.ext

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** Reads a Chrome/Firefox-style extension's manifest.json, keeping what Multiview can run. */
object ChromeManifest {

    interface Files {
        fun exists(path: String): Boolean
        fun readText(path: String): String?
    }

    /** APIs that need a browser around the page, which Multiview doesn't offer to extensions. */
    private val unavailableApis = setOf(
        "tabs", "webrequest", "webrequestblocking", "declarativenetrequest", "declarativenetrequestwithhostaccess",
        "declarativenetrequestfeedback", "cookies", "history", "bookmarks", "downloads", "management", "contextmenus",
        "notifications", "nativemessaging", "identity", "scripting", "alarms", "webnavigation", "proxy", "topsites",
        "sessions", "tabcapture", "desktopcapture", "browsingdata", "windows", "menus",
    )

    private fun cleanPath(p: String): String? = Archive.safeName(p.trim().removePrefix("/"))

    fun parse(manifestText: String, files: Files, sourceUrl: String = ""): Extension {
        val m = try {
            JSONObject(manifestText.removePrefix("\uFEFF"))
        } catch (e: JSONException) {
            throw ExtensionException("This extension's manifest.json can't be read.")
        }
        val mv = m.optInt("manifest_version", 0)
        if (mv != 2 && mv != 3) throw ExtensionException("Unsupported extension format (manifest version $mv).")

        // Translated text: __MSG_name__ comes from _locales/<default>/messages.json.
        val defaultLocale = m.optString("default_locale")
        val messages = listOf(defaultLocale, "en", "en_US", "en_GB").filter { it.isNotEmpty() }.firstNotNullOfOrNull { loc ->
            files.readText("_locales/$loc/messages.json")?.let { runCatching { JSONObject(it.removePrefix("\uFEFF")) }.getOrNull() }
        }
        fun resolve(s: String): String = Regex("""__MSG_([A-Za-z0-9_@]+)__""").replace(s) { r ->
            val key = r.groupValues[1].lowercase()
            val entry = messages?.keys()?.asSequence()?.firstOrNull { it.lowercase() == key }?.let { messages.optJSONObject(it) }
            entry?.optString("message")?.takeIf { it.isNotEmpty() } ?: r.value
        }

        val name = resolve(m.optString("name", "")).trim().ifEmpty { "Unnamed extension" }.take(120)
        val warnings = ArrayList<String>()
        val units = ArrayList<ExtUnit>()
        val scripts = m.optJSONArray("content_scripts")
        for (i in 0 until (scripts?.length() ?: 0)) {
            val cs = scripts!!.optJSONObject(i) ?: continue
            val matches = cs.optJSONArray("matches").strings(100).filter { it.length <= 300 }
            if (matches.isEmpty()) continue
            fun existing(key: String): List<String> = cs.optJSONArray(key).strings(100).mapNotNull { f ->
                val p = cleanPath(f)
                when {
                    p == null -> null
                    !files.exists(p) -> {
                        warnings.add("The file “$p” is missing from the package.")
                        null
                    }
                    else -> p
                }
            }
            val js = existing("js")
            val css = existing("css")
            if (js.isEmpty() && css.isEmpty()) continue
            units.add(
                ExtUnit(
                    matches = matches,
                    excludeMatches = cs.optJSONArray("exclude_matches").strings(100),
                    excludes = cs.optJSONArray("exclude_globs").strings(100),
                    includeGlobs = cs.optJSONArray("include_globs").strings(100),
                    runAt = when (cs.optString("run_at", "document_idle")) {
                        "document_start" -> "document-start"
                        "document_end" -> "document-end"
                        else -> "document-idle"
                    },
                    allFrames = cs.optBoolean("all_frames", false),
                    js = js, css = css,
                )
            )
        }
        if (units.isEmpty()) {
            throw ExtensionException(
                "This extension has nothing that runs inside web pages (no content scripts), so Multiview can't use it. " +
                    "Android's browser engine can't run extension background pages, popups or toolbar buttons."
            )
        }

        val permissions = ArrayList<String>()
        for (key in listOf("permissions", "host_permissions", "optional_permissions")) {
            m.optJSONArray(key).strings(200).forEach { if (it !in permissions) permissions.add(it) }
        }

        val unsupported = ArrayList<String>()
        val bg = m.optJSONObject("background")
        if (bg != null && (bg.has("service_worker") || bg.has("scripts") || bg.has("page"))) {
            unsupported.add("Its background script (the part that usually does the extension's main work)")
        }
        for (key in listOf("action", "browser_action", "page_action")) {
            val a = m.optJSONObject(key) ?: continue
            unsupported.add(if (a.has("default_popup")) "Its toolbar popup" else "Its toolbar button")
            break
        }
        if (m.has("options_page") || m.has("options_ui")) unsupported.add("Its settings page")
        if (m.has("chrome_url_overrides")) unsupported.add("Its new-tab or history page")
        if (m.has("devtools_page")) unsupported.add("Its developer tools panel")
        if (m.has("side_panel")) unsupported.add("Its side panel")
        if (m.has("commands")) unsupported.add("Its keyboard shortcuts")
        if (m.has("declarative_net_request")) unsupported.add("Its site-blocking rules")
        val badApis = permissions.filter { it.lowercase() in unavailableApis }
        if (badApis.isNotEmpty()) unsupported.add("Browser features it asks for that Multiview doesn't offer: " + badApis.joinToString(", "))

        val war = ArrayList<String>()
        val wr = m.optJSONArray("web_accessible_resources")
        for (i in 0 until (wr?.length() ?: 0)) {
            when (val e = wr!!.opt(i)) {
                is String -> war.add(e)
                is JSONObject -> e.optJSONArray("resources").strings(500).forEach { war.add(it) }
            }
        }

        val trimmed = JSONObject()
            .put("manifest_version", mv).put("name", name).put("version", m.optString("version"))
            .put("description", resolve(m.optString("description")))
        val gecko = m.optJSONObject("browser_specific_settings")?.optJSONObject("gecko")?.optString("id")
            ?: m.optJSONObject("applications")?.optJSONObject("gecko")?.optString("id")
        val identity = m.optString("key").ifEmpty { gecko.orEmpty() }.ifEmpty { name }
        val author = when (val a = m.opt("author")) {
            is String -> a
            is JSONObject -> a.optString("email")
            else -> ""
        }

        return Extension(
            id = "c" + UserscriptParser.sha256Hex(identity).take(16),
            kind = ExtKind.CHROME,
            name = name,
            version = m.optString("version").take(40),
            description = resolve(m.optString("description")).take(400),
            author = author.take(120),
            sourceUrl = sourceUrl,
            permissions = permissions,
            units = units,
            webAccessible = war.mapNotNull { cleanPath(it) }.distinct(),
            messages = messages,
            manifest = trimmed,
            unsupported = unsupported,
            warnings = warnings.distinct(),
        )
    }
}
