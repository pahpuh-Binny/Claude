package io.github.pahpuhbinny.multiview.ext

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class ArchiveTest {

    @get:Rule
    val tmp = TemporaryFolder()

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

    private fun le(n: Int) = byteArrayOf(n.toByte(), (n shr 8).toByte(), (n shr 16).toByte(), (n shr 24).toByte())

    @Test
    fun extractsFilesAndFolders() {
        val dest = tmp.newFolder("out")
        val n = Archive.extract(zip("manifest.json" to "{}", "js/a.js" to "alert(1)", "img/x.txt" to "x"), dest)
        assertEquals(3, n)
        assertEquals("alert(1)", File(dest, "js/a.js").readText())
    }

    @Test
    fun refusesPathsThatEscapeTheFolder() {
        for (evil in listOf("../evil.txt", "a/../../evil.txt", "/etc/passwd", "..\\evil.txt", "C:/x.txt")) {
            val dest = tmp.newFolder()
            try {
                Archive.extract(zip(evil to "boom"), dest)
                fail("accepted $evil")
            } catch (e: ExtensionException) {
                assertTrue(e.message!!.contains("unsafe"))
            }
            assertFalse(File(dest.parentFile, "evil.txt").exists())
        }
    }

    @Test
    fun stopsZipBombsAndTooManyFiles() {
        val big = "A".repeat(300_000)
        try {
            Archive.extract(zip("a.txt" to big, "b.txt" to big), tmp.newFolder(), limits = Archive.Limits(maxTotal = 400_000))
            fail("should be too large")
        } catch (e: ExtensionException) {
            assertTrue(e.message!!.contains("too large"))
        }
        try {
            Archive.extract(zip("a.txt" to big), tmp.newFolder(), limits = Archive.Limits(maxEntry = 1000))
            fail("should be too large")
        } catch (e: ExtensionException) {
            assertTrue(e.message!!.contains("too large"))
        }
        try {
            Archive.extract(zip("a" to "1", "b" to "2", "c" to "3"), tmp.newFolder(), limits = Archive.Limits(maxFiles = 2))
            fail("should have too many files")
        } catch (e: ExtensionException) {
            assertTrue(e.message!!.contains("too many"))
        }
    }

    @Test
    fun findsManifestAtTheTopOrInOneFolder() {
        assertEquals("", Archive.manifestPrefix(zip("manifest.json" to "{}", "a.js" to "")))
        assertEquals("my-ext/", Archive.manifestPrefix(zip("my-ext/manifest.json" to "{}", "my-ext/a.js" to "")))
        assertNull(Archive.manifestPrefix(zip("readme.txt" to "x")))
        val dest = tmp.newFolder("flat")
        Archive.extract(zip("my-ext/manifest.json" to "{}", "my-ext/js/a.js" to "x"), dest, prefix = "my-ext/")
        assertTrue(File(dest, "manifest.json").isFile && File(dest, "js/a.js").isFile)
    }

    @Test
    fun stripsChromeHeaders() {
        val z = zip("manifest.json" to "{}")
        val magic = "Cr24".toByteArray()
        val header3 = ByteArray(7) { 9 }
        val crx3 = magic + le(3) + le(header3.size) + header3 + z
        assertArrayEquals(z, Archive.zipBytes(crx3))
        val pub = ByteArray(5) { 1 }
        val sig = ByteArray(6) { 2 }
        val crx2 = magic + le(2) + le(pub.size) + le(sig.size) + pub + sig + z
        assertArrayEquals(z, Archive.zipBytes(crx2))
        assertArrayEquals(z, Archive.zipBytes(z))
    }

    @Test
    fun refusesDamagedPackages() {
        for (bad in listOf("plain text".toByteArray(), "Cr24".toByteArray() + le(3) + le(9999) + ByteArray(20), "Cr24".toByteArray() + le(7) + ByteArray(30))) {
            try {
                Archive.zipBytes(bad)
                fail("should be refused")
            } catch (e: ExtensionException) {
                // expected
            }
        }
    }

    @Test
    fun safeNameRules() {
        assertEquals("a/b.js", Archive.safeName("a//./b.js"))
        assertEquals("a/b.js", Archive.safeName("a\\b.js"))
        assertNull(Archive.safeName("../a"))
        assertNull(Archive.safeName("a/../b"))
        assertNull(Archive.safeName("/a"))
        assertNull(Archive.safeName("a\u0000b"))
        assertNull(Archive.safeName("C:evil"))
        assertNull(Archive.safeName(""))
    }
}
