package io.github.pahpuhbinny.multiview

import io.github.pahpuhbinny.multiview.vault.GallerySelection
import io.github.pahpuhbinny.multiview.vault.GallerySelection.Video
import org.junit.Assert.assertEquals
import org.junit.Test

class GallerySelectionTest {

    // a is the oldest, f the newest
    private val vault = listOf("a", "b", "c", "d", "e", "f").mapIndexed { i, id -> Video(id, 1000L + i) }
    private fun ids(l: List<Video>) = l.map { it.id }

    @Test
    fun allShowsEverythingNewestFirstWithoutASavedOrder() {
        assertEquals(listOf("f", "e", "d", "c", "b", "a"), ids(GallerySelection.visible(vault, null, "all", emptyList(), emptySet(), 4)))
    }

    @Test
    fun removedVideosAreLeftOutOfAllAndLatest() {
        val hidden = setOf("f", "c")
        assertEquals(listOf("e", "d", "b", "a"), ids(GallerySelection.visible(vault, null, "all", emptyList(), hidden, 0)))
        // Latest 3 skips the removed newest video and takes the next ones.
        assertEquals(listOf("e", "d", "b"), ids(GallerySelection.visible(vault, null, "latest", emptyList(), hidden, 3)))
    }

    @Test
    fun latestTakesTheNewestN() {
        assertEquals(listOf("f", "e"), ids(GallerySelection.visible(vault, null, "latest", emptyList(), emptySet(), 2)))
        assertEquals(6, GallerySelection.visible(vault, null, "latest", emptyList(), emptySet(), 0).size)
        assertEquals(6, GallerySelection.visible(vault, null, "latest", emptyList(), emptySet(), 24).size)
    }

    @Test
    fun latestIgnoresYourSavedOrder() {
        val order = listOf("a", "b", "c", "d", "e", "f")
        assertEquals(listOf("f", "e"), ids(GallerySelection.visible(vault, order, "latest", emptyList(), emptySet(), 2)))
    }

    @Test
    fun pickedKeepsYourPickOrderAndDropsMissingVideos() {
        val picked = listOf("c", "gone", "a", "c", "e")
        assertEquals(listOf("c", "a", "e"), ids(GallerySelection.visible(vault, null, "picked", picked, setOf("c"), 4)))
    }

    @Test
    fun savedOrderIsKeptAndNewDownloadsComeFirst() {
        val order = listOf("b", "a", "d")            // c, e, f are newer downloads that aren't in the saved order
        assertEquals(listOf("f", "e", "c", "b", "a", "d"), ids(GallerySelection.ordered(vault, order)))
    }

    @Test
    fun deletedVideosInTheSavedOrderAreIgnored() {
        val order = listOf("zzz", "a", "yyy", "b")
        assertEquals(listOf("f", "e", "d", "c", "a", "b"), ids(GallerySelection.ordered(vault, order)))
    }

    @Test
    fun nothingLeftWhenEverythingIsRemoved() {
        assertEquals(emptyList<String>(), ids(GallerySelection.visible(vault, null, "all", emptyList(), vault.map { it.id }.toSet(), 4)))
    }
}
