package io.github.pahpuhbinny.multiview.ext

import org.json.JSONObject
import java.io.File
import java.security.SecureRandom

/**
 * Where installed extensions live on disk: <root>/<id>/ext.json, <root>/<id>/files/..., <root>/<id>/values.json.
 * Takes the folder as a parameter so it can be tested on its own.
 */
class ExtensionStore(val root: File) {

    init {
        root.mkdirs()
    }

    companion object {
        private val idPattern = Regex("^[uc][0-9a-f]{16}$")
        const val MAX_VALUE_BYTES = 256 * 1024
        const val MAX_TOTAL_BYTES = 1024 * 1024
        const val MAX_KEYS = 2000
        const val MAX_KEY_LENGTH = 200

        fun validId(id: String) = idPattern.matches(id)

        fun newSecret(): String = ByteArray(16).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
    }

    fun dir(id: String): File {
        require(validId(id)) { "bad extension id" }
        return File(root, id)
    }

    fun filesDir(id: String) = File(dir(id), "files")

    @Synchronized
    fun list(): List<Extension> =
        (root.listFiles() ?: emptyArray()).filter { it.isDirectory && validId(it.name) }.mapNotNull { d ->
            runCatching { Extension.fromJson(JSONObject(File(d, "ext.json").readText())) }.getOrNull()
        }.sortedBy { it.name.lowercase() }

    @Synchronized
    fun get(id: String): Extension? {
        if (!validId(id)) return null
        val f = File(dir(id), "ext.json")
        return if (f.isFile) runCatching { Extension.fromJson(JSONObject(f.readText())) }.getOrNull() else null
    }

    @Synchronized
    fun save(ext: Extension) {
        val d = dir(ext.id)
        d.mkdirs()
        val tmp = File(d, "ext.json.tmp")
        tmp.writeText(ext.toJson().toString())
        if (!tmp.renameTo(File(d, "ext.json"))) {
            File(d, "ext.json").writeText(ext.toJson().toString())
            tmp.delete()
        }
    }

    @Synchronized
    fun remove(id: String) {
        if (validId(id)) dir(id).deleteRecursively()
    }

    /** A file inside the extension's files folder, or null if the path escapes it or doesn't exist. */
    fun file(id: String, relative: String): File? {
        val clean = Archive.safeName(relative) ?: return null
        val base = filesDir(id).canonicalFile
        val f = File(base, clean).canonicalFile
        return if (f.path.startsWith(base.path + File.separator) && f.isFile) f else null
    }

    fun readBytes(id: String, relative: String): ByteArray? = file(id, relative)?.readBytes()

    fun readText(id: String, relative: String): String? = readBytes(id, relative)?.toString(Charsets.UTF_8)

    // ---------------------------------------------------------------- saved values

    @Synchronized
    fun values(id: String): JSONObject {
        val f = File(dir(id), "values.json")
        return try {
            if (f.isFile) JSONObject(f.readText()) else JSONObject()
        } catch (e: Exception) {
            JSONObject()
        }
    }

    /** Saves ([json] is the value as JSON text) or deletes ([json] null) one value. False if it was refused. */
    @Synchronized
    fun setValue(id: String, key: String, json: String?): Boolean {
        if (key.isEmpty() || key.length > MAX_KEY_LENGTH) return false
        val v = values(id)
        if (json == null) {
            v.remove(key)
        } else {
            if (json.length > MAX_VALUE_BYTES) return false
            val parsed = try {
                JSONObject("{\"v\":$json}").get("v")
            } catch (e: Exception) {
                return false
            }
            v.put(key, parsed)
            if (v.length() > MAX_KEYS) return false
            if (v.toString().length > MAX_TOTAL_BYTES) return false
        }
        File(dir(id), "values.json").writeText(v.toString())
        return true
    }

    @Synchronized
    fun clearValues(id: String) {
        File(dir(id), "values.json").delete()
    }
}
