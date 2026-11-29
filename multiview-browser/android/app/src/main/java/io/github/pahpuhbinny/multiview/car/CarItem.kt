package io.github.pahpuhbinny.multiview.car

import java.io.InputStream

/** A video the phone can send to the car. */
abstract class CarItem(
    val id: String,
    val title: String,
    val mime: String,
    val durationMs: Long,
    val width: Int,
    val height: Int,
) {
    /** Size in bytes, or -1 if unknown (then the car can play but not seek). May block on the network. */
    abstract fun size(): Long

    /** The video from byte [start] to the end. The caller closes it. */
    abstract fun open(start: Long): InputStream

    /** A small JPEG picture of the video, if there is one. */
    open fun thumbnail(): ByteArray? = null
}
