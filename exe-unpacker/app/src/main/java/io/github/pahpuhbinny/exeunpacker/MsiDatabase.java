package io.github.pahpuhbinny.exeunpacker;

import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Reads the tables of a Windows Installer (.msi) database.
 *
 * An .msi stores its files under internal keys such as "filA1B2". The real names
 * and folders are in the File, Component and Directory tables, which 7-Zip
 * writes out as raw streams named "!File" and so on.
 */
final class MsiDatabase {
    private static final Map<String, String> FOLDERS = new HashMap<>();
    static {
        String[] f = {
            "ProgramFilesFolder", "Program Files", "ProgramFiles64Folder", "Program Files",
            "ProgramFiles6432Folder", "Program Files",
            "CommonFilesFolder", "Program Files/Common Files", "CommonFiles64Folder", "Program Files/Common Files",
            "CommonFiles6432Folder", "Program Files/Common Files",
            "WindowsFolder", "Windows", "SystemFolder", "Windows/System32", "System64Folder", "Windows/System32",
            "FontsFolder", "Windows/Fonts", "AppDataFolder", "AppData/Roaming", "LocalAppDataFolder", "AppData/Local",
            "CommonAppDataFolder", "ProgramData", "ProgramMenuFolder", "Start Menu/Programs",
            "StartMenuFolder", "Start Menu", "StartupFolder", "Start Menu/Programs/Startup",
            "DesktopFolder", "Desktop", "PersonalFolder", "Documents", "TempFolder", "Temp" };
        for (int i = 0; i < f.length; i += 2) FOLDERS.put(f[i], f[i + 1]);
    }

    private final File dir;
    private final List<String> strings = new ArrayList<>();
    private final Map<String, List<String[]>> columns = new HashMap<>(); // table -> {name, type}
    private boolean wideRefs;

    MsiDatabase(File streamDir) throws IOException {
        dir = streamDir;
        try {
            readStrings();
            // The _Columns table describes every other table, so its own layout is fixed.
            List<String[]> self = new ArrayList<>();
            self.add(new String[] {"Table", "" + 0x0840});
            self.add(new String[] {"Number", "" + 2});
            self.add(new String[] {"Name", "" + 0x0840});
            self.add(new String[] {"Type", "" + 2});
            columns.put("_Columns", self);
            for (Map<String, String> r : table("_Columns"))
                columns.computeIfAbsent(r.get("Table"), k -> new ArrayList<>())
                        .add(new String[] {r.get("Name"), r.get("Type")});
        } catch (RuntimeException e) {
            throw new IOException("Damaged MSI database", e);
        }
    }

    private ByteBuffer stream(String name) throws IOException {
        File f = new File(dir, "!" + name);
        byte[] data = f.isFile() ? Files.readAllBytes(f.toPath()) : new byte[0];
        return ByteBuffer.wrap(data).order(ByteOrder.LITTLE_ENDIAN);
    }

    private void readStrings() throws IOException {
        ByteBuffer pool = stream("_StringPool");
        ByteBuffer data = stream("_StringData");
        if (pool.remaining() < 4) throw new IOException("No MSI string pool");
        int codepage = pool.getShort() & 0xffff;
        wideRefs = (pool.getShort() & 0x8000) != 0;
        Charset cs = charset(codepage);
        strings.add("");
        while (pool.remaining() >= 4) {
            int len = pool.getShort() & 0xffff;
            int refs = pool.getShort() & 0xffff;
            // A string of 64 KB or more keeps its length in the next entry.
            if (len == 0 && refs != 0 && pool.remaining() >= 4) len = pool.getInt();
            byte[] b = new byte[len];
            data.get(b);
            strings.add(new String(b, cs));
        }
    }

    private static Charset charset(int codepage) {
        if (codepage == 0 || codepage == 65001) return StandardCharsets.UTF_8;
        for (String n : new String[] {"windows-" + codepage, "MS" + codepage, "x-windows-" + codepage})
            if (Charset.isSupported(n)) return Charset.forName(n);
        return StandardCharsets.ISO_8859_1;
    }

    /** Rows of a table as column name -> text. Numbers become decimal text. */
    List<Map<String, String>> table(String name) throws IOException {
        List<Map<String, String>> rows = new ArrayList<>();
        List<String[]> cols = columns.get(name);
        ByteBuffer b = stream(name);
        if (cols == null || b.remaining() == 0) return rows;
        try {
            int refSize = wideRefs ? 3 : 2, rowSize = 0;
            int[] sizes = new int[cols.size()];
            for (int c = 0; c < sizes.length; c++) {
                int type = Integer.parseInt(cols.get(c)[1]);
                if (isBinary(type)) sizes[c] = 2;
                else if (isString(type)) sizes[c] = refSize;
                else sizes[c] = (type & 0xff) == 4 ? 4 : 2;
                rowSize += sizes[c];
            }
            int count = b.remaining() / rowSize;
            for (int r = 0; r < count; r++) rows.add(new HashMap<>());
            // Tables are stored one column after another.
            for (int c = 0; c < sizes.length; c++) {
                int type = Integer.parseInt(cols.get(c)[1]);
                for (int r = 0; r < count; r++) {
                    int v = b.getShort() & 0xffff;
                    if (sizes[c] == 3) v |= (b.get() & 0xff) << 16;
                    if (sizes[c] == 4) v |= (b.getShort() & 0xffff) << 16;
                    String text;
                    if (isString(type) && !isBinary(type)) text = strings.get(v);
                    else text = "" + (sizes[c] == 4 ? v ^ 0x80000000 : v - 0x8000);
                    rows.get(r).put(cols.get(c)[0], text);
                }
            }
        } catch (RuntimeException e) {
            throw new IOException("Damaged MSI table " + name, e);
        }
        return rows;
    }

    private static boolean isString(int type) { return (type & 0x0800) != 0; }
    private static boolean isBinary(int type) { return (type & 0x0fff & ~0x1000) == 0x0900; }

    /** Internal file key -> path the installer would create, using "/" separators. */
    Map<String, String> filePaths() throws IOException {
        Map<String, Map<String, String>> dirs = new HashMap<>();
        for (Map<String, String> r : table("Directory")) dirs.put(r.get("Directory"), r);
        Map<String, String> componentDir = new HashMap<>();
        for (Map<String, String> r : table("Component")) componentDir.put(r.get("Component"), r.get("Directory_"));
        Map<String, String> out = new LinkedHashMap<>();
        for (Map<String, String> r : table("File")) {
            String folder = folder(componentDir.get(r.get("Component_")), dirs, 0);
            String name = safe(longName(r.get("FileName")));
            if (name.isEmpty()) name = safe(r.get("File"));
            out.put(r.get("File"), folder.isEmpty() ? name : folder + "/" + name);
        }
        return out;
    }

    /** Cabinets that sit next to the .msi instead of inside it. */
    List<String> externalCabinets() throws IOException {
        List<String> out = new ArrayList<>();
        for (Map<String, String> r : table("Media")) {
            String cab = r.get("Cabinet");
            if (cab != null && !cab.isEmpty() && !cab.startsWith("#")) out.add(cab);
        }
        return out;
    }

    private static String folder(String id, Map<String, Map<String, String>> dirs, int depth) {
        Map<String, String> r = id == null ? null : dirs.get(id);
        if (r == null || depth > 64) return "";
        String known = FOLDERS.get(id);
        if (known != null) return known;
        String parent = r.get("Directory_Parent");
        if (parent == null || parent.isEmpty() || parent.equals(id)) return "";
        String base = folder(parent, dirs, depth + 1);
        // "target:source", and each side can be "short|long".
        String name = r.get("DefaultDir");
        int colon = name.indexOf(':');
        name = safe(longName(colon >= 0 ? name.substring(0, colon) : name));
        if (name.isEmpty()) return base; // "." means the parent folder itself
        return base.isEmpty() ? name : base + "/" + name;
    }

    private static String longName(String s) { return s.substring(s.indexOf('|') + 1); }

    /** One safe path part: no separators, no "..", nothing Android storage rejects. */
    static String safe(String s) {
        s = s.replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f]", "_").trim();
        return s.matches("\\.*") ? "" : s;
    }
}
