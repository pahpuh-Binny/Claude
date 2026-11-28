package io.github.pahpuhbinny.multiview.ext

import org.json.JSONArray
import org.json.JSONObject

/** Builds the document-start script for one unit of an extension from the runtime template (assets/js/ext-unit.js). */
object UnitScript {
    const val CODE_MARK = "/*__CODE__*/"
    const val UNIT_MARK = "/*__UNIT__*/null"

    /**
     * Puts [code] where the template's code marker is and [config] where its unit marker is.
     * The config goes in only after the code marker, so nothing in the code can be mistaken for a marker.
     */
    fun build(template: String, config: JSONObject, code: String): String {
        val i = template.indexOf(CODE_MARK)
        require(i >= 0) { "template has no code marker" }
        val head = template.substring(0, i)
        var tail = template.substring(i + CODE_MARK.length)
        val j = tail.indexOf(UNIT_MARK)
        require(j >= 0) { "template has no unit marker" }
        tail = tail.substring(0, j) + config.toString() + tail.substring(j + UNIT_MARK.length)
        return head + "\n" + code + "\n" + tail
    }

    /** The address a Chrome extension's own files are served from (see PageClient). */
    fun baseUrl(extId: String) = "https://$extId$RESOURCE_HOST_SUFFIX/"

    const val RESOURCE_HOST_SUFFIX = ".mvext.invalid"

    fun config(
        ext: Extension,
        unit: ExtUnit,
        bridge: String,
        values: JSONObject,
        css: List<String>,
        resources: JSONObject,
    ): JSONObject {
        val chrome = ext.kind == ExtKind.CHROME
        val o = JSONObject()
            .put("ext", ext.id).put("secret", ext.secret).put("bridge", bridge)
            .put("kind", if (chrome) "chrome" else "userscript")
            .put("name", ext.name)
            .put("matches", unit.matches.toJsonArray()).put("excludeMatches", unit.excludeMatches.toJsonArray())
            .put("includes", unit.includes.toJsonArray()).put("excludes", unit.excludes.toJsonArray())
            .put("includeGlobs", unit.includeGlobs.toJsonArray()).put("globQ", chrome)
            .put("runAt", unit.runAt).put("allFrames", unit.allFrames)
            .put("grants", ext.grants.toJsonArray())
            .put("values", values).put("css", JSONArray(css)).put("resources", resources)
            .put("base", baseUrl(ext.id))
        if (chrome) {
            o.put("manifest", ext.manifest ?: JSONObject())
            o.put("messages", ext.messages ?: JSONObject())
        } else {
            o.put("meta", ext.header)
            o.put(
                "info", JSONObject()
                    .put("name", ext.name).put("namespace", ext.namespace).put("version", ext.version)
                    .put("description", ext.description).put("author", ext.author)
                    .put("run-at", unit.runAt).put("grant", ext.grants.toJsonArray())
                    .put("matches", unit.matches.toJsonArray()).put("includes", unit.includes.toJsonArray())
                    .put("excludes", unit.excludes.toJsonArray())
            )
        }
        return o
    }
}
