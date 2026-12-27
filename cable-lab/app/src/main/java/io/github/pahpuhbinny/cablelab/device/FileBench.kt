package io.github.pahpuhbinny.cablelab.device

import android.content.Context
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import java.io.FileInputStream
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.util.Random

data class FileTest(val writeMBs: Float, val readMBs: Float, val errors: Int, val megabytes: Int)

/** Writes a temporary file to a folder the user picked, reads it back, checks it, and deletes it. */
fun fileBench(ctx: Context, tree: Uri, megabytes: Int = 256, progress: (Float, Float) -> Unit): Result<FileTest> = runCatching {
    val dir = DocumentFile.fromTreeUri(ctx, tree) ?: error("Couldn't open that folder.")
    val file = dir.createFile("application/octet-stream", "cable-lab-test.bin") ?: error("That folder can't be written to.")
    val block = ByteArray(1024 * 1024).also { Random(7).nextBytes(it) }
    fun stamp(i: Int) = ByteBuffer.wrap(block).putInt(0, i)
    try {
        // Stop early on slow drives so the test stays under about 20 seconds.
        var wrote = 0
        val w0 = System.nanoTime()
        ctx.contentResolver.openFileDescriptor(file.uri, "w")!!.use { fd ->
            FileOutputStream(fd.fileDescriptor).use { o ->
                while (wrote < megabytes) {
                    stamp(wrote); o.write(block); wrote++
                    if (wrote % 16 == 0) fd.fileDescriptor.sync()
                    val s = (System.nanoTime() - w0) / 1e9f
                    progress(0.5f * wrote / megabytes, wrote * 1.048576f / s)
                    if (s > 10 && wrote % 16 == 0) break
                }
                fd.fileDescriptor.sync()
            }
        }
        val writeRate = wrote * 1.048576f / ((System.nanoTime() - w0) / 1e9f)

        var errors = 0
        val readRate: Float
        ctx.contentResolver.openFileDescriptor(file.uri, "r")!!.use { fd ->
            Native.forget(fd.fd)
            val buf = ByteArray(block.size)
            var ns = 0L
            FileInputStream(fd.fileDescriptor).use { inp ->
                for (i in 0 until wrote) {
                    val t = System.nanoTime()
                    var n = 0
                    while (n < buf.size) { val r = inp.read(buf, n, buf.size - n); if (r < 0) break; n += r }
                    ns += System.nanoTime() - t
                    stamp(i)
                    if (n != buf.size || !buf.contentEquals(block)) errors++
                    progress(0.5f + 0.5f * (i + 1) / wrote, (i + 1) * 1.048576f / (ns / 1e9f))
                }
            }
            readRate = wrote * 1.048576f / (ns / 1e9f)
        }
        FileTest(writeRate, readRate, errors, wrote)
    } finally {
        file.delete()
    }
}
