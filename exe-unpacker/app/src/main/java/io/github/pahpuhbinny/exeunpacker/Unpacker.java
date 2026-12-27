package io.github.pahpuhbinny.exeunpacker;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns an installer into the folder of files it would install, without running
 * it. Has no Android dependencies, so the unit tests run it on a computer.
 */
final class Unpacker {
    enum Kind { INNO, NSIS, MSI, BUNDLE, ARCHIVE, PROGRAM }

    interface Listener {
        void step(String fileName);
        void percent(int value);
    }

    static final class PasswordNeeded extends IOException {
        PasswordNeeded() { super("Password needed"); }
    }

    static final class Result {
        Kind kind;
        String typeName;
        final List<String> warnings = new ArrayList<>();
    }

    private static final int MAX_DEPTH = 3, MAX_NESTED = 30;
    private static final Pattern PAYLOAD = Pattern.compile("(?i)\\d+\\.(cab|msi|zip|7z|exe)");

    private final Engine engine;
    private final File temp;
    private final Listener listener;
    private int nestedCount;

    Unpacker(Engine engine, File temp, Listener listener) {
        this.engine = engine;
        this.temp = temp;
        this.listener = listener;
    }

    /** Unpacks src into dest (created here). */
    Result unpack(File src, File dest, String password, boolean nested) throws IOException {
        return unpack(src, dest, password == null ? "" : password, nested, 0);
    }

    private Result unpack(File src, File dest, String password, boolean nested, int depth) throws IOException {
        listener.step(src.getName());
        Result result = identify(src, password);
        if (!dest.isDirectory() && !dest.mkdirs()) throw new IOException("Cannot create " + dest);
        switch (result.kind) {
            case INNO: unpackInno(src, dest, password, result); break;
            case MSI: unpackMsi(src, dest, result); break;
            case BUNDLE: unpackBundle(src, dest, password, result); break;
            case PROGRAM: // Nothing packed inside: the folder just holds the program.
                Files.copy(src.toPath(), new File(dest, src.getName()).toPath(), StandardCopyOption.REPLACE_EXISTING);
                break;
            default: extract(src, dest, password, result);
        }
        if (nested && depth < MAX_DEPTH) unpackNested(dest, dest, result, depth);
        return result;
    }

    // ---- What is it? ----

    private Result identify(File src, String password) throws IOException {
        Result r = new Result();
        boolean exe = isExe(src);
        if (exe) {
            Engine.Output v = engine.inno(null, "--data-version", "--color=0", src.getPath());
            if (v.code == 0) {
                r.kind = Kind.INNO;
                r.typeName = "Inno Setup";
                return r;
            }
        }
        Engine.Output list = engine.sevenZip(null, "l", "-slt", "-p" + password, "--", src.getPath());
        String type = null;
        boolean msi = false;
        for (String l : list.lines) {
            if (type == null && l.startsWith("Type = ")) type = l.substring(7).trim();
        }
        if (type == null) {
            checkPassword(list);
            if (!exe) throw new IOException("This file is not an installer or archive the app can read.");
            type = "PE";
        }
        if (type.equals("Compound"))
            msi = engine.sevenZip(null, "l", "-tcompound", "--", src.getPath()).contains("!_StringPool");

        r.typeName = type;
        if (msi) {
            r.kind = Kind.MSI;
            r.typeName = "Windows Installer (MSI)";
        } else if (type.equalsIgnoreCase("Nsis")) {
            r.kind = Kind.NSIS;
            r.typeName = "NSIS";
        } else if (exe && (type.equals("PE") || type.equals("Cab"))) {
            // Look past the program itself for packages stuck onto or into it.
            int payloads = 0;
            for (String l : engine.sevenZip(null, "l", "-slt", "-t#", "--", src.getPath()).lines)
                if (l.startsWith("Path = ") && isPayload(l.substring(7).trim())) payloads++;
            if (type.equals("Cab") && payloads < 2) {
                r.kind = Kind.ARCHIVE;
            } else if (payloads > 0) {
                r.kind = Kind.BUNDLE;
                r.typeName = "setup bundle";
            } else {
                r.kind = Kind.PROGRAM;
                r.typeName = "program";
            }
        } else {
            r.kind = Kind.ARCHIVE;
        }
        return r;
    }

    /** Parser mode names parts "1.exe", "2.cab"; number 1 is the program itself. */
    private static boolean isPayload(String name) {
        return PAYLOAD.matcher(name).matches() && !name.equalsIgnoreCase("1.exe");
    }

    private static boolean isExe(File f) throws IOException {
        try (FileInputStream in = new FileInputStream(f)) {
            return in.read() == 'M' && in.read() == 'Z';
        }
    }

    // ---- Each kind ----

    private void extract(File src, File dest, String password, Result r) throws IOException {
        finish(engine.sevenZip(listener::percent, "x", "-y", "-bsp1", "-p" + password,
                "-o" + dest.getPath(), "--", src.getPath()), src, dest, r);
    }

    private void unpackInno(File src, File dest, String password, Result r) throws IOException {
        List<String> a = new ArrayList<>(Arrays.asList("--extract", "--silent", "--color=0", "--progress=1",
                "--collisions=rename", "--timestamps=none", "--output-dir=" + dest.getPath()));
        if (!password.isEmpty()) a.add("--password=" + password);
        a.add("--");
        a.add(src.getPath());
        Engine.Output out = engine.inno(listener::percent, a.toArray(new String[0]));
        // Skipping encrypted files is only a warning to innoextract.
        if (out.contains("contains encrypted files")) throw new PasswordNeeded();
        finish(out, src, dest, r);
    }

    private void unpackMsi(File src, File dest, Result r) throws IOException {
        File streams = freshTemp("msi");
        File raw = new File(dest, ".unpacking");
        try {
            finish(engine.sevenZip(null, "x", "-y", "-tcompound", "-o" + streams.getPath(), "--", src.getPath()),
                    src, streams, r);
            MsiDatabase db = new MsiDatabase(streams);
            Map<String, String> paths = db.filePaths();
            List<File> cabs = new ArrayList<>();
            File[] all = streams.listFiles();
            if (all != null) for (File f : all) if (startsWith(f, "MSCF")) cabs.add(f);
            for (String name : db.externalCabinets()) {
                File cab = findIgnoreCase(src.getParentFile(), name);
                if (cab != null) cabs.add(cab);
                else r.warnings.add("Missing companion file " + name + ". Choose it together with the installer.");
            }
            for (File cab : cabs) extract(cab, raw, "", r);

            int missing = 0;
            for (Map.Entry<String, String> e : paths.entrySet()) {
                File from = new File(raw, e.getKey());
                if (from.isFile()) move(from, unused(new File(dest, e.getValue())));
                else missing++;
            }
            if (missing > 0) r.warnings.add(missing + " files listed in " + src.getName() + " were not inside it.");
        } finally {
            delete(streams);
            delete(raw);
        }
    }

    /** An .exe carrying several packages, such as a WiX "Burn" bundle. */
    private void unpackBundle(File src, File dest, String password, Result r) throws IOException {
        File parts = new File(dest, ".unpacking");
        try {
            finish(engine.sevenZip(listener::percent, "x", "-y", "-bsp1", "-t#", "-o" + parts.getPath(),
                    "--", src.getPath()), src, parts, r);
            File[] files = parts.listFiles();
            if (files == null) return;
            Arrays.sort(files, (a, b) -> Long.compare(number(a), number(b)));
            List<File> roots = new ArrayList<>();
            for (File f : files) {
                if (!isPayload(f.getName())) continue;
                String name = f.getName().toLowerCase(Locale.ROOT);
                if (name.endsWith(".msi") || name.endsWith(".exe")) {
                    move(f, unused(new File(dest, "package" + name)));
                } else {
                    File to = new File(dest, "part" + name.substring(0, name.indexOf('.')));
                    extract(f, to, password, r);
                    delete(f);
                    roots.add(to);
                }
            }
            restoreBurnNames(dest, roots);
        } finally {
            delete(parts);
        }
    }

    private static long number(File f) {
        Matcher m = Pattern.compile("^\\d{1,9}").matcher(f.getName());
        return m.find() ? Long.parseLong(m.group()) : 0;
    }

    /** Burn stores files as "a0", "u1"...; its manifest, stored as "0", has the names. */
    private static void restoreBurnNames(File dest, List<File> roots) throws IOException {
        for (File root : roots) {
            File manifest = new File(root, "0");
            if (!manifest.isFile() || manifest.length() > 16_000_000) continue;
            String xml = new String(Files.readAllBytes(manifest.toPath()), StandardCharsets.UTF_8);
            if (!xml.contains("<BurnManifest")) continue;
            Matcher tag = Pattern.compile("<Payload\\s[^>]*>").matcher(xml);
            while (tag.find()) {
                String source = attribute(tag.group(), "SourcePath"), path = attribute(tag.group(), "FilePath");
                if (source == null || path == null || !source.matches("\\w+")) continue;
                StringBuilder clean = new StringBuilder();
                for (String part : path.split("[\\\\/]")) {
                    part = MsiDatabase.safe(part);
                    if (!part.isEmpty()) clean.append('/').append(part);
                }
                if (clean.length() == 0) continue;
                for (File r : roots) {
                    File from = new File(r, source);
                    if (from.isFile()) {
                        move(from, unused(new File(r, clean.substring(1))));
                        break;
                    }
                }
            }
            move(manifest, unused(new File(root, "BurnManifest.xml")));
            return;
        }
    }

    private static String attribute(String tag, String name) {
        Matcher m = Pattern.compile("\\s" + name + "\\s*=\\s*[\"']([^\"']*)[\"']").matcher(tag);
        return !m.find() ? null : m.group(1).replace("&quot;", "\"").replace("&apos;", "'")
                .replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&");
    }

    // ---- Installers inside the installer ----

    private void unpackNested(File top, File dir, Result r, int depth) throws IOException {
        List<File> found = new ArrayList<>();
        findInstallers(dir, found);
        for (File f : found) {
            if (nestedCount >= MAX_NESTED) {
                r.warnings.add("Stopped after " + MAX_NESTED + " inner installers. Tap the others to unpack them.");
                return;
            }
            nestedCount++;
            engine.checkCancelled();
            // The only file here is the program itself: do not go round in circles.
            if (r.kind == Kind.PROGRAM) return;
            try {
                if (identify(f, "").kind == Kind.PROGRAM) continue;
                Result inner = unpack(f, folderFor(f), "", true, depth + 1);
                r.warnings.addAll(inner.warnings);
            } catch (Engine.Cancelled e) {
                throw e;
            } catch (PasswordNeeded e) {
                r.warnings.add(f.getName() + " needs a password. Tap it to unpack it.");
            } catch (IOException e) {
                r.warnings.add("Could not unpack " + f.getName() + ": " + e.getMessage());
            }
        }
    }

    private static void findInstallers(File dir, List<File> out) {
        File[] files = dir.listFiles();
        if (files == null) return;
        Arrays.sort(files);
        for (File f : files) {
            if (f.isDirectory()) findInstallers(f, out);
            else if (isInstaller(f.getName())) out.add(f);
        }
    }

    /** Judged by name: .msi files, and .exe files called setup or install. */
    static boolean isInstaller(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        if (n.endsWith(".msi")) return true;
        return n.endsWith(".exe") && (n.contains("setup") || n.contains("install"))
                && !n.contains("unins");
    }

    /** A new folder next to an installer, named after it. */
    static File folderFor(File installer) {
        return unused(new File(installer.getParentFile(), baseName(installer.getName()) + " files"));
    }

    static String baseName(String name) {
        int dot = name.lastIndexOf('.');
        String b = MsiDatabase.safe(dot > 0 ? name.substring(0, dot) : name);
        return b.isEmpty() ? "installer" : b;
    }

    // ---- Helpers ----

    private void finish(Engine.Output out, File src, File dest, Result r) throws IOException {
        if (out.code == 0) return;
        checkPassword(out);
        if (out.contains("No space left")) throw new IOException("Not enough free storage.");
        String detail = "";
        for (String l : out.lines)
            if (l.contains("ERROR") || l.toLowerCase(Locale.ROOT).contains("error") || l.contains("Warning")) {
                detail = l.trim();
                break;
            }
        String[] made = dest.list();
        if (made == null || made.length == 0)
            throw new IOException(detail.isEmpty() ? "Could not unpack " + src.getName() : detail);
        r.warnings.add("Some files in " + src.getName() + " may be incomplete"
                + (detail.isEmpty() ? "." : ": " + detail));
    }

    private static void checkPassword(Engine.Output out) throws PasswordNeeded {
        for (String l : out.lines) {
            String s = l.toLowerCase(Locale.ROOT);
            if (s.contains("wrong password") || s.contains("incorrect password") || s.contains("encrypted archive")
                    || s.contains("password required") || s.contains("is encrypted") || s.contains("are encrypted"))
                throw new PasswordNeeded();
        }
    }

    private File freshTemp(String name) throws IOException {
        File f;
        int i = 0;
        do f = new File(temp, name + i++); while (f.exists());
        if (!f.mkdirs()) throw new IOException("Cannot create " + f);
        return f;
    }

    private static boolean startsWith(File f, String magic) throws IOException {
        if (!f.isFile()) return false;
        byte[] want = magic.getBytes(StandardCharsets.US_ASCII);
        try (FileInputStream in = new FileInputStream(f)) {
            for (byte b : want) if (in.read() != b) return false;
        }
        return true;
    }

    private static File findIgnoreCase(File dir, String name) {
        File[] files = dir == null ? null : dir.listFiles();
        if (files != null) for (File f : files) if (f.getName().equalsIgnoreCase(name)) return f;
        return null;
    }

    private static void move(File from, File to) throws IOException {
        File parent = to.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs())
            throw new IOException("Cannot create " + parent);
        Files.move(from.toPath(), to.toPath());
    }

    /** f, or "name (2).ext" and so on when f exists already. */
    static File unused(File f) {
        String n = f.getName();
        int dot = n.lastIndexOf('.');
        String base = dot > 0 ? n.substring(0, dot) : n, ext = dot > 0 ? n.substring(dot) : "";
        File out = f;
        for (int i = 2; out.exists(); i++) out = new File(f.getParentFile(), base + " (" + i + ")" + ext);
        return out;
    }

    static void delete(File f) {
        if (!Files.isSymbolicLink(f.toPath())) {
            File[] kids = f.listFiles();
            if (kids != null) for (File k : kids) delete(k);
        }
        f.delete();
    }
}
