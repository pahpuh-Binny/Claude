package io.github.pahpuhbinny.multiview.ext

import org.json.JSONArray
import org.json.JSONObject

/** Something went wrong reading or installing an extension; the message is safe to show. */
class ExtensionException(message: String) : Exception(message)

enum class ExtKind { USERSCRIPT, CHROME }

internal fun JSONArray?.strings(max: Int = 500): List<String> {
    if (this == null) return emptyList()
    val out = ArrayList<String>()
    for (i in 0 until minOf(length(), max)) {
        val s = opt(i)
        if (s is String && s.isNotEmpty()) out.add(s)
    }
    return out
}

internal fun Collection<String>.toJsonArray(): JSONArray = JSONArray().also { a -> forEach { a.put(it) } }

/** One piece of code the browser adds to pages: its sites, timing and the files it runs. */
data class ExtUnit(
    val matches: List<String> = emptyList(),
    val excludeMatches: List<String> = emptyList(),
    /** Userscript @include: a glob or /regex/. */
    val includes: List<String> = emptyList(),
    /** Userscript @exclude, or a Chrome extension's exclude_globs. */
    val excludes: List<String> = emptyList(),
    /** A Chrome extension's include_globs: must match in addition to [matches]. */
    val includeGlobs: List<String> = emptyList(),
    val runAt: String = "document-idle",
    val allFrames: Boolean = true,
    /** Files (relative to the extension's files folder), run in this order. */
    val js: List<String> = emptyList(),
    val css: List<String> = emptyList(),
) {
    fun toJson(): JSONObject = JSONObject()
        .put("matches", matches.toJsonArray()).put("excludeMatches", excludeMatches.toJsonArray())
        .put("includes", includes.toJsonArray()).put("excludes", excludes.toJsonArray())
        .put("includeGlobs", includeGlobs.toJsonArray()).put("runAt", runAt).put("allFrames", allFrames)
        .put("js", js.toJsonArray()).put("css", css.toJsonArray())

    companion object {
        fun fromJson(o: JSONObject) = ExtUnit(
            o.optJSONArray("matches").strings(), o.optJSONArray("excludeMatches").strings(),
            o.optJSONArray("includes").strings(), o.optJSONArray("excludes").strings(),
            o.optJSONArray("includeGlobs").strings(), o.optString("runAt", "document-idle"),
            o.optBoolean("allFrames", true), o.optJSONArray("js").strings(), o.optJSONArray("css").strings(),
        )
    }
}

data class ExtResource(val file: String, val mime: String)

/** An installed userscript or Chrome-style extension. */
data class Extension(
    val id: String,
    val kind: ExtKind,
    val name: String,
    val version: String = "",
    val description: String = "",
    val author: String = "",
    val enabled: Boolean = true,
    val installedAt: Long = 0L,
    val sourceUrl: String = "",
    /** Checked on every message the script sends to the app; unique to this extension. */
    val secret: String = "",
    /** Userscript @grant, lower-cased without the GM_ / GM. prefix. */
    val grants: List<String> = emptyList(),
    /** Userscript @connect: the sites it may contact. */
    val connects: List<String> = emptyList(),
    /** A Chrome extension's permissions, for display. */
    val permissions: List<String> = emptyList(),
    val units: List<ExtUnit> = emptyList(),
    val resources: Map<String, ExtResource> = emptyMap(),
    /** Files a web page may load from a Chrome extension (globs). */
    val webAccessible: List<String> = emptyList(),
    val messages: JSONObject? = null,
    val manifest: JSONObject? = null,
    /** Parts of the extension Multiview can't run, in plain words. */
    val unsupported: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
    val lastError: String = "",
    /** A userscript's metadata block. */
    val header: String = "",
    val namespace: String = "",
) {
    /** Every site pattern the extension runs on, for display. */
    val sites: List<String>
        get() = units.flatMap { it.matches + it.includes }.distinct()

    /** True if it runs on practically every website. */
    val runsEverywhere: Boolean
        get() = sites.any { it == "<all_urls>" || it == "*" || it.matches(Regex("""^(\*|https?|http\*)://\*(/.*)?$""")) }

    fun toJson(): JSONObject = JSONObject()
        .put("id", id).put("kind", kind.name).put("name", name).put("version", version)
        .put("description", description).put("author", author).put("enabled", enabled)
        .put("installedAt", installedAt).put("sourceUrl", sourceUrl).put("secret", secret)
        .put("grants", grants.toJsonArray()).put("connects", connects.toJsonArray())
        .put("permissions", permissions.toJsonArray())
        .put("units", JSONArray().also { a -> units.forEach { a.put(it.toJson()) } })
        .put("resources", JSONObject().also { o -> resources.forEach { (k, v) -> o.put(k, JSONObject().put("file", v.file).put("mime", v.mime)) } })
        .put("webAccessible", webAccessible.toJsonArray())
        .put("messages", messages ?: JSONObject.NULL).put("manifest", manifest ?: JSONObject.NULL)
        .put("unsupported", unsupported.toJsonArray()).put("warnings", warnings.toJsonArray())
        .put("lastError", lastError).put("header", header).put("namespace", namespace)

    companion object {
        fun fromJson(o: JSONObject): Extension {
            val units = o.optJSONArray("units")
            val res = o.optJSONObject("resources")
            return Extension(
                id = o.getString("id"),
                kind = runCatching { ExtKind.valueOf(o.getString("kind")) }.getOrDefault(ExtKind.USERSCRIPT),
                name = o.optString("name", "Unnamed"),
                version = o.optString("version"),
                description = o.optString("description"),
                author = o.optString("author"),
                enabled = o.optBoolean("enabled", true),
                installedAt = o.optLong("installedAt"),
                sourceUrl = o.optString("sourceUrl"),
                secret = o.optString("secret"),
                grants = o.optJSONArray("grants").strings(),
                connects = o.optJSONArray("connects").strings(),
                permissions = o.optJSONArray("permissions").strings(),
                units = (0 until (units?.length() ?: 0)).mapNotNull { units!!.optJSONObject(it)?.let(ExtUnit::fromJson) },
                resources = res?.keys()?.asSequence()?.associateWith { k ->
                    val r = res.getJSONObject(k)
                    ExtResource(r.optString("file"), r.optString("mime", "application/octet-stream"))
                } ?: emptyMap(),
                webAccessible = o.optJSONArray("webAccessible").strings(),
                messages = o.optJSONObject("messages"),
                manifest = o.optJSONObject("manifest"),
                unsupported = o.optJSONArray("unsupported").strings(),
                warnings = o.optJSONArray("warnings").strings(),
                lastError = o.optString("lastError"),
                header = o.optString("header"),
                namespace = o.optString("namespace"),
            )
        }
    }
}
