package io.github.pahpuhbinny.unpack;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Turns names found inside archives into names that are safe to create on disk. */
final class SafePath {
    private static final int MAX_NAME_BYTES = 240;
    private static final String[] COMPRESSED = {
            ".gz", ".bz2", ".xz", ".zst", ".lz4", ".lzma", ".lz", ".z"};
    private static final String[] ARCHIVES = {
            ".zip", ".7z", ".rar", ".tar", ".tgz", ".tbz2", ".tbz", ".txz", ".tzst",
            ".cab", ".iso", ".cpio", ".lha", ".lzh", ".cbz", ".cbr"};

    private SafePath() {}

    /**
     * Splits an entry's path into folder and file names. "..", "." and leading
     * slashes are dropped, so the result can never point outside the target folder.
     */
    static List<String> split(String raw) {
        List<String> parts = new ArrayList<>();
        for (String part : raw.replace('\\', '/').split("/")) {
            String clean = cleanName(part);
            if (!clean.isEmpty()) parts.add(clean);
        }
        return parts;
    }

    /** Replaces characters SD cards can't store. Returns "" for ".", ".." and blanks. */
    static String cleanName(String name) {
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < name.length(); i++) {
            char c = name.charAt(i);
            out.append(c < 0x20 || c == 0x7f || "\"*:<>?|/\\".indexOf(c) >= 0 ? '_' : c);
        }
        // FAT drops trailing dots and spaces, which also turns "." and ".." into "".
        int end = out.length();
        while (end > 0 && (out.charAt(end - 1) == '.' || out.charAt(end - 1) == ' ')) end--;
        int start = 0;
        while (start < end && out.charAt(start) == ' ') start++;
        return shorten(out.substring(start, end));
    }

    /** Keeps names under the usual 255-byte limit, preserving the extension. */
    private static String shorten(String name) {
        if (utf8Length(name) <= MAX_NAME_BYTES) return name;
        int dot = name.lastIndexOf('.');
        String ext = dot > 0 && name.length() - dot <= 12 ? name.substring(dot) : "";
        String base = name.substring(0, name.length() - ext.length());
        while (utf8Length(base) + utf8Length(ext) > MAX_NAME_BYTES) {
            base = base.substring(0, base.offsetByCodePoints(base.length(), -1));
        }
        return base + ext;
    }

    private static int utf8Length(String s) {
        return s.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
    }

    /** "photos.tar.gz" becomes "photos": the folder an archive is extracted into. */
    static String folderFor(String archiveName) {
        String name = stripSuffix(archiveName, COMPRESSED);
        name = cleanName(stripSuffix(name, ARCHIVES));
        return name.isEmpty() ? "Extracted" : name;
    }

    /** Name of the single file in "notes.txt.gz", or null if it isn't that kind of file. */
    static String singleFileName(String archiveName) {
        String name = stripSuffix(archiveName, COMPRESSED);
        if (name.equals(archiveName)) return null;
        String clean = cleanName(name);
        return clean.isEmpty() ? null : clean;
    }

    private static String stripSuffix(String name, String[] suffixes) {
        String lower = name.toLowerCase(Locale.ROOT);
        for (String s : suffixes) {
            if (lower.endsWith(s) && name.length() > s.length()) {
                return name.substring(0, name.length() - s.length());
            }
        }
        return name;
    }
}
