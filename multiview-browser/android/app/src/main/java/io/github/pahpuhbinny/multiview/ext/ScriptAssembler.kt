package io.github.pahpuhbinny.multiview.ext

import org.json.JSONObject

/** Turns installed extensions into the document-start scripts the browser adds to pages. */
object ScriptAssembler {

    const val MAX_UNIT_CODE = 6 * 1024 * 1024

    class Result(
        val scripts: List<String>,
        /** Problems found while building, by extension id. */
        val errors: Map<String, String>,
    )

    /**
     * One script per unit of each enabled extension, so a script with a syntax error breaks only itself.
     * [base64] encodes a userscript's @resource files (java.util.Base64 in tests, android.util.Base64 on the phone).
     */
    fun assemble(
        template: String,
        extensions: List<Extension>,
        store: ExtensionStore,
        bridge: String,
        base64: (ByteArray) -> String,
    ): Result {
        val out = ArrayList<String>()
        val errors = LinkedHashMap<String, String>()
        for (e in extensions) {
            if (!e.enabled) continue
            val values = store.values(e.id)
            val resources = JSONObject()
            for ((name, r) in e.resources) {
                val bytes = store.readBytes(e.id, r.file) ?: continue
                resources.put(name, JSONObject().put("b64", base64(bytes)).put("mime", r.mime))
            }
            for (u in e.units) {
                val code = u.js.joinToString("\n;\n") { store.readText(e.id, it) ?: "" }
                if (code.length > MAX_UNIT_CODE) {
                    errors[e.id] = "This script is too large to run."
                    continue
                }
                val css = u.css.mapNotNull { store.readText(e.id, it) }
                if (code.isBlank() && css.isEmpty()) continue
                out.add(UnitScript.build(template, UnitScript.config(e, u, bridge, values, css, resources), code))
            }
        }
        return Result(out, errors)
    }
}
