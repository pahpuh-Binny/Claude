package io.github.pahpuhbinny.multiview.car

import android.content.Context
import android.graphics.Bitmap
import io.github.pahpuhbinny.multiview.vault.Vault
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.nio.channels.Channels

/** A saved video, decrypted on the fly as the car reads it. Nothing is written to disk. */
class VaultCarItem(private val context: Context, private val v: Vault.Item) :
    CarItem(v.id, v.title, v.mime, v.durationMs, v.width, v.height) {

    override fun size(): Long = v.sizeBytes

    override fun open(start: Long): InputStream {
        val channel = Vault.openChannel(context, v.id)
        if (start > 0) channel.position(start)
        // Closing the stream closes the channel.
        return Channels.newInputStream(channel)
    }

    override fun thumbnail(): ByteArray? {
        val bmp = Vault.thumbnail(context, v.id, 2) ?: return null
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.JPEG, 72, out)
        return out.toByteArray()
    }
}
