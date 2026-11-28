package io.github.pahpuhbinny.multiview.ext

import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.util.zip.ZipInputStream

/** Opening extension packages (.zip, .xpi, .crx) without letting them write outside their folder. */
object Archive {

    fun isZip(b: ByteArray) = b.size > 4 && b[0] == 'P'.code.toByte() && b[1] == 'K'.code.toByte()

    fun isCrx(b: ByteArray) =
        b.size > 16 && b[0] == 'C'.code.toByte() && b[1] == 'r'.code.toByte() && b[2] == '2'.code.toByte() && b[3] == '4'.code.toByte()

    private fun le32(b: ByteArray, at: Int): Long =
        (b[at].toLong() and 0xff) or ((b[at + 1].toLong() and 0xff) shl 8) or
            ((b[at + 2].toLong() and 0xff) shl 16) or ((b[at + 3].toLong() and 0xff) shl 24)

    /** The zip inside a package: strips the Chrome (.crx) header, passes plain zips through. */
    fun zipBytes(b: ByteArray): ByteArray {
        if (isZip(b)) return b
        if (!isCrx(b)) throw ExtensionException("This file isn't a userscript or an extension package (.zip, .crx or .xpi).")
        val version = le32(b, 4)
        val start = when (version) {
            3L -> 12L + le32(b, 8)
            2L -> 16L + le32(b, 8) + le32(b, 12)
            else -> throw ExtensionException("Unsupported .crx version $version.")
        }
        if (start < 0 || start >= b.size - 4) throw ExtensionException("This .crx file is damaged.")
        val zip = b.copyOfRange(start.toInt(), b.size)
        if (!isZip(zip)) throw ExtensionException("This .crx file is damaged.")
        return zip
    }

    /**
     * A relative path that stays inside its folder, or null. Rejects `..`, absolute paths,
     * drive letters and NUL.
     */
    fun safeName(raw: String): String? {
        if (raw.indexOf('\u0000') >= 0) return null
        val n = raw.replace('\\', '/')
        if (n.startsWith("/")) return null
        val parts = n.split('/').filter { it.isNotEmpty() && it != "." }
        if (parts.isEmpty() || parts.any { it == ".." || it.contains(':') }) return null
        return parts.joinToString("/")
    }

    /** Where manifest.json is: "" for the top level, or the name of the one folder holding everything ("dir/"). */
    fun manifestPrefix(zip: ByteArray): String? {
        var best: String? = null
        ZipInputStream(ByteArrayInputStream(zip)).use { zin ->
            var n = 0
            while (true) {
                val e = zin.nextEntry ?: break
                if (++n > 20_000) break
                val name = safeName(e.name) ?: continue
                if (e.isDirectory) continue
                if (name == "manifest.json") return ""
                val parts = name.split('/')
                if (parts.size == 2 && parts[1] == "manifest.json" && best == null) best = parts[0] + "/"
            }
        }
        return best
    }

    class Limits(val maxFiles: Int = 4000, val maxTotal: Long = 64L * 1024 * 1024, val maxEntry: Long = 32L * 1024 * 1024)

    /** Unpacks [zip] into [dest] (dropping [prefix]). Returns the number of files written. */
    fun extract(zip: ByteArray, dest: File, prefix: String = "", limits: Limits = Limits()): Int {
        dest.mkdirs()
        val root = dest.canonicalFile
        var files = 0
        var total = 0L
        ZipInputStream(ByteArrayInputStream(zip)).use { zin ->
            while (true) {
                val e = zin.nextEntry ?: break
                val full = safeName(e.name) ?: throw ExtensionException("The package contains an unsafe file path (“${e.name.take(60)}”).")
                if (!full.startsWith(prefix) && !(full + "/").startsWith(prefix)) continue
                val name = full.removePrefix(prefix)
                if (name.isEmpty()) continue
                val target = File(root, name).canonicalFile
                if (target.path != root.path && !target.path.startsWith(root.path + File.separator)) {
                    throw ExtensionException("The package contains an unsafe file path.")
                }
                if (e.isDirectory) {
                    target.mkdirs()
                    continue
                }
                if (++files > limits.maxFiles) throw ExtensionException("The package has too many files.")
                target.parentFile?.mkdirs()
                var entryBytes = 0L
                FileOutputStream(target).use { out ->
                    val buf = ByteArray(32 * 1024)
                    while (true) {
                        val n = zin.read(buf)
                        if (n < 0) break
                        entryBytes += n
                        total += n
                        if (entryBytes > limits.maxEntry || total > limits.maxTotal) throw ExtensionException("The package is too large when unpacked.")
                        out.write(buf, 0, n)
                    }
                }
            }
        }
        return files
    }
}
