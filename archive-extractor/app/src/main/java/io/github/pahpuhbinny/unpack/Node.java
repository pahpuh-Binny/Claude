package io.github.pahpuhbinny.unpack;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** A file or folder in the browser. Folders keep running totals so scrolling stays fast. */
final class Node {
    final Node parent;
    final String name;
    final boolean folder;
    int index = -1; // the entry's position in the archive; files only
    long size;
    int files;
    int selected;
    private final Map<String, Node> folders = new HashMap<>();
    private final List<Node> children = new ArrayList<>();
    private List<Node> sorted;

    Node(Node parent, String name, boolean folder) {
        this.parent = parent;
        this.name = name;
        this.folder = folder;
    }

    static Node root() {
        return new Node(null, "", true);
    }

    private Node child(String folderName) {
        Node n = folders.get(folderName);
        if (n == null) {
            n = new Node(this, folderName, true);
            folders.put(folderName, n);
            children.add(n);
        }
        return n;
    }

    void addFolder(List<String> path) {
        Node n = this;
        for (String part : path) n = n.child(part);
    }

    void addFile(List<String> path, int index, long size) {
        if (path.isEmpty()) return;
        Node dir = this;
        for (String part : path.subList(0, path.size() - 1)) dir = dir.child(part);
        Node file = new Node(dir, path.get(path.size() - 1), false);
        file.index = index;
        dir.children.add(file);
        for (Node n = file; n != null; n = n.parent) {
            n.files++;
            n.size += Math.max(0, size);
        }
    }

    /** Folders first, then by name. */
    List<Node> children() {
        if (sorted == null) {
            sorted = new ArrayList<>(children);
            sorted.sort((a, b) -> a.folder != b.folder
                    ? (a.folder ? -1 : 1) : a.name.compareToIgnoreCase(b.name));
        }
        return sorted;
    }

    void select(boolean on) {
        int before = selected;
        mark(on);
        for (Node p = parent; p != null; p = p.parent) p.selected += selected - before;
    }

    private void mark(boolean on) {
        selected = on ? files : 0;
        for (Node c : children) c.mark(on);
    }

    void collectSelected(Collection<Integer> into) {
        if (selected == 0) return;
        if (!folder) into.add(index);
        for (Node c : children) c.collectSelected(into);
    }

    String path() {
        return parent == null ? "" : parent.path() + "/" + name;
    }
}
