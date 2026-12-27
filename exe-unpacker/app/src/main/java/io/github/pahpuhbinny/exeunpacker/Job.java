package io.github.pahpuhbinny.exeunpacker;

import android.content.Context;
import android.net.Uri;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.util.List;

/**
 * One unpacking run. It lives outside the activity, so rotating or reopening the
 * screen does not stop it. All fields are read and written on the main thread.
 */
final class Job implements Unpacker.Listener {
    static final class Source {
        final Uri uri;
        final String name;
        final long size;
        Source(Uri uri, String name, long size) { this.uri = uri; this.name = name; this.size = size; }
    }

    enum State { COPYING, UNPACKING, DONE, NEEDS_PASSWORD, FAILED, CANCELLED }

    /** The latest run, or null. */
    static Job current;
    static Runnable onChange;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    final List<Source> sources; // the installer first, then companion files
    final File local;           // set instead of sources for a file already unpacked
    final boolean nested;
    State state = State.COPYING;
    String step;
    int percent = -1;
    String error;
    File dest;
    Unpacker.Result result;

    private final Context app;
    private final Engine engine;
    volatile boolean cancelled;
    private int lastPercent = -1; // worker thread only

    private Job(Context context, List<Source> sources, File local, boolean nested) {
        app = context.getApplicationContext();
        this.sources = sources;
        this.local = local;
        this.nested = nested;
        step = local != null ? local.getName() : sources.get(0).name;
        String libs = app.getApplicationInfo().nativeLibraryDir;
        engine = new Engine(libs + "/lib7zz.so", libs + "/libinnoextract.so");
    }

    static void start(Context c, List<Source> sources, File local, boolean nested, String password) {
        Job job = new Job(c, sources, local, nested);
        current = job;
        new Thread(() -> job.run(password), "unpack").start();
        changed();
    }

    static boolean busy() {
        return current != null && (current.state == State.COPYING || current.state == State.UNPACKING);
    }

    static File outputRoot() {
        return new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Exe Unpacker");
    }

    void cancel() {
        cancelled = true;
        engine.cancel();
        changed();
    }

    void retry(String password) { start(app, sources, local, nested, password); }

    private static void changed() { if (onChange != null) onChange.run(); }

    private void post(Runnable change) {
        MAIN.post(() -> {
            change.run();
            if (current == this) changed();
        });
    }

    @Override public void step(String fileName) {
        lastPercent = -1;
        post(() -> { state = State.UNPACKING; step = fileName; percent = -1; });
    }

    @Override public void percent(int value) {
        if (value == lastPercent) return;
        lastPercent = value;
        post(() -> percent = value);
    }

    private void run(String password) {
        File work = new File(app.getCacheDir(), "work");
        File out = null;
        try {
            Unpacker.delete(work); // Left over if Android stopped the app earlier.
            File in = new File(work, "in"), temp = new File(work, "temp");
            if (!in.mkdirs() || !temp.mkdirs()) throw new IOException("Cannot create working folder");
            File src = local != null ? local : copy(in);
            File root = outputRoot();
            if (!root.isDirectory() && !root.mkdirs()) throw new IOException("Cannot create " + root);
            out = local != null ? Unpacker.folderFor(local)
                    : Unpacker.unused(new File(root, Unpacker.baseName(src.getName())));
            Unpacker.Result r = new Unpacker(engine, temp, this).unpack(src, out, password, nested);
            File made = out;
            post(() -> { result = r; dest = made; state = State.DONE; });
        } catch (Engine.Cancelled e) {
            if (out != null) Unpacker.delete(out);
            post(() -> state = State.CANCELLED);
        } catch (Unpacker.PasswordNeeded e) {
            if (out != null) Unpacker.delete(out);
            post(() -> state = State.NEEDS_PASSWORD);
        } catch (IOException | RuntimeException e) {
            if (out != null) Unpacker.delete(out);
            post(() -> { error = e.getMessage() != null ? e.getMessage() : e.toString(); state = State.FAILED; });
        } finally {
            Unpacker.delete(work);
        }
    }

    /** The engines need real files, so copy what was picked into private storage. */
    private File copy(File dir) throws IOException {
        long total = 0, done = 0;
        for (Source s : sources) total += Math.max(0, s.size);
        // Room for this copy, and at least as much again for what comes out of it.
        if (app.getCacheDir().getUsableSpace() < total * 2)
            throw new IOException(app.getString(R.string.no_space,
                    android.text.format.Formatter.formatFileSize(app, total * 2)));
        File first = null;
        byte[] buf = new byte[1 << 18];
        for (Source s : sources) {
            String name = MsiDatabase.safe(s.name);
            File to = Unpacker.unused(new File(dir, name.isEmpty() ? "installer.exe" : name));
            if (first == null) first = to;
            try (InputStream in = app.getContentResolver().openInputStream(s.uri);
                 OutputStream o = Files.newOutputStream(to.toPath())) {
                if (in == null) throw new IOException("Cannot open " + s.name);
                for (int n; (n = in.read(buf)) > 0; ) {
                    if (cancelled) throw new Engine.Cancelled();
                    o.write(buf, 0, n);
                    done += n;
                    if (total > 0) percent((int) Math.min(100, done * 100 / total));
                }
            }
        }
        return first;
    }
}
