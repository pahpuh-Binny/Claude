package io.github.pahpuhbinny.multiview.vault

/**
 * Decides which saved videos the gallery shows. Kept free of Android
 * classes so it can be tested on its own.
 */
object GallerySelection {

    const val ALL = "all"
    const val LATEST = "latest"
    const val PICKED = "picked"

    /** [id]s with a creation time, newest first once sorted. */
    data class Video(val id: String, val createdAt: Long)

    /**
     * Puts videos in your saved [order]. Videos not in it (new downloads) go
     * first, newest first, so a fresh download shows up at the front.
     */
    fun ordered(vault: List<Video>, order: List<String>?): List<Video> {
        val newestFirst = vault.sortedByDescending { it.createdAt }
        if (order == null) return newestFirst
        val pos = order.withIndex().associate { it.value to it.index }
        val fresh = newestFirst.filter { it.id !in pos }
        val known = newestFirst.filter { it.id in pos }.sortedBy { pos[it.id] }
        return fresh + known
    }

    /**
     * - ALL: every video in your order, except ones you removed ([hidden]).
     * - LATEST: the newest [count] videos (all of them when [count] is 0), except removed ones.
     * - PICKED: exactly the videos you picked, in the order you picked them; ones that no longer exist are dropped.
     */
    fun visible(
        vault: List<Video>,
        order: List<String>?,
        source: String,
        picked: List<String>,
        hidden: Set<String>,
        count: Int,
    ): List<Video> = when (source) {
        PICKED -> {
            val byId = vault.associateBy { it.id }
            picked.distinct().mapNotNull { byId[it] }
        }
        LATEST -> vault.sortedByDescending { it.createdAt }.filter { it.id !in hidden }.let { if (count <= 0) it else it.take(count) }
        else -> ordered(vault, order).filter { it.id !in hidden }
    }
}
