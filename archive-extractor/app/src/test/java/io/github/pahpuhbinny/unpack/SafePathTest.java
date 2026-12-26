package io.github.pahpuhbinny.unpack;

import static org.junit.Assert.*;

import org.junit.Test;

import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class SafePathTest {
    @Test
    public void neverLeavesTheFolder() {
        assertEquals(List.of("etc", "passwd"), SafePath.split("../../etc/passwd"));
        assertEquals(List.of("abs", "x"), SafePath.split("/abs/./x"));
        assertEquals(List.of("C_", "win", "x"), SafePath.split("C:\\win\\..\\x"));
        assertTrue(SafePath.split("../..").isEmpty());
        assertTrue(SafePath.split(".. /. ./").isEmpty());
    }

    @Test
    public void cleansNamesForSdCards() {
        assertEquals("a_b_.txt", SafePath.cleanName("a:b?.txt"));
        assertEquals(".hidden", SafePath.cleanName(".hidden"));
        assertEquals("name", SafePath.cleanName("name. ."));
    }

    @Test
    public void shortensLongNamesButKeepsTheExtension() {
        String s = SafePath.cleanName("☃".repeat(200) + ".jpeg");
        assertTrue(s.endsWith("☃.jpeg"));
        assertTrue(s.getBytes(StandardCharsets.UTF_8).length <= 240);
    }

    @Test
    public void namesFolders() {
        assertEquals("photos", SafePath.folderFor("photos.tar.gz"));
        assertEquals("photos", SafePath.folderFor("photos.TGZ"));
        assertEquals("v1.2", SafePath.folderFor("v1.2.zip"));
        assertEquals("Extracted", SafePath.folderFor("..."));
        assertEquals("notes.txt", SafePath.singleFileName("notes.txt.gz"));
        assertNull(SafePath.singleFileName("notes.txt"));
    }

    @Test
    public void selectionTotalsStayInStep() {
        Node root = Node.root();
        root.addFile(List.of("a", "1"), 0, 10);
        root.addFile(List.of("a", "b", "2"), 1, 20);
        root.addFile(List.of("3"), 2, -1);
        root.addFolder(List.of("empty"));
        assertEquals(3, root.files);
        assertEquals(30, root.size);
        Node a = root.children().get(0);
        a.select(true);
        assertEquals(2, root.selected);
        a.children().get(0).children().get(0).select(false);
        assertEquals(1, root.selected);
        Set<Integer> picked = new HashSet<>();
        root.collectSelected(picked);
        assertEquals(Set.of(0), picked);
        root.select(true);
        assertEquals(3, root.selected);
        assertEquals(2, a.selected);
        root.select(false);
        assertEquals(0, a.selected);
    }
}
