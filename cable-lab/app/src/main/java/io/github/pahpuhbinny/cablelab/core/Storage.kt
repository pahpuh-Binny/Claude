package io.github.pahpuhbinny.cablelab.core

import java.nio.ByteBuffer
import java.nio.ByteOrder

/** USB mass-storage "bulk-only" packets. Read commands only: nothing here can change a drive. */
object Bot {
    const val CBW_LEN = 31
    const val CSW_LEN = 13

    fun command(tag: Int, dataLen: Int, lun: Int, cdb: ByteArray): ByteArray =
        ByteBuffer.allocate(CBW_LEN).order(ByteOrder.LITTLE_ENDIAN).apply {
            putInt(0x43425355); putInt(tag); putInt(dataLen)
            put(0x80.toByte()); put(lun.toByte()); put(cdb.size.toByte()); put(cdb)
        }.array()

    /** Status byte (0 = OK), or null if this is not the reply to [tag]. */
    fun status(csw: ByteArray, tag: Int): Int? {
        if (csw.size < CSW_LEN) return null
        val b = ByteBuffer.wrap(csw).order(ByteOrder.LITTLE_ENDIAN)
        if (b.int != 0x53425355 || b.int != tag) return null
        return csw[12].toInt() and 0xff
    }

    fun testUnitReady() = ByteArray(6)
    fun requestSense() = byteArrayOf(0x03, 0, 0, 0, 18, 0)
    fun inquiry() = byteArrayOf(0x12, 0, 0, 0, 36, 0)
    fun readCapacity() = ByteArray(10).also { it[0] = 0x25 }
    fun read10(lba: Int, blocks: Int): ByteArray =
        ByteBuffer.allocate(10).put(0x28).put(0).putInt(lba).put(0).putShort(blocks.toShort()).put(0).array()

    /** (number of blocks, block size) */
    fun parseCapacity(b: ByteArray): Pair<Long, Int> {
        val buf = ByteBuffer.wrap(b)
        return ((buf.int.toLong() and 0xffffffffL) + 1) to buf.int
    }

    fun parseInquiry(b: ByteArray): String =
        String(b, 8, 24, Charsets.US_ASCII).replace(Regex("[^ -~]"), "").trim().replace(Regex("\\s+"), " ")
}
