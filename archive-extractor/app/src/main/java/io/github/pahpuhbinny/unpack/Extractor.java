package io.github.pahpuhbinny.unpack;

import java.io.Closeable;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.channels.WritableByteChannel;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/** Copies entries out of an archive into a Sink. */
final class Extractor {
    /** Where extracted files go. */
    interface Sink {
        void folder(List<String> path) throws IOException;

        Output file(List<String> path) throws IOException;
    }

    interface Output extends Closeable {
        WritableByteChannel channel();

        /** Removes a file that couldn't be finished. Called after close(). */
        void delete();
    }

    interface Progress {
        void update(String file, float fraction);

        boolean cancelled();
    }

    static final class Result {
        int files;
        long bytes;
        int links;
        boolean cancelled;
        boolean passwordNeeded;
        final List<String> problems = new ArrayList<>();
    }

    private Extractor() {}

    /** @param wanted entry positions to extract, or null for everything */
    static Result run(ArchiveReader reader, Set<Integer> wanted, Sink sink, Progress progress) {
        Result result = new Result();
        ByteBuffer buffer = ByteBuffer.allocateDirect(256 * 1024);
        List<List<String>> folders = new ArrayList<>();
        int remaining = wanted == null ? -1 : wanted.size();
        try {
            for (int index = 0; remaining != 0 && reader.next(); index++) {
                if (progress.cancelled()) {
                    result.cancelled = true;
                    break;
                }
                if (wanted != null) {
                    if (!wanted.contains(index)) continue;
                    remaining--;
                }
                List<String> path = SafePath.split(reader.path);
                if (path.isEmpty()) continue;
                if (reader.directory) {
                    folders.add(path);
                } else if (!reader.regular) {
                    result.links++;
                } else if (!copy(reader, path, sink, buffer, progress, result)) {
                    break;
                }
            }
        } catch (IOException e) {
            fail(result, null, e);
        }
        // Files bring their own folders, so this only adds the empty ones. It waits until
        // now so that a wrong password or a cancel doesn't leave bare folders behind.
        if (!result.passwordNeeded && !result.cancelled) {
            try {
                for (List<String> path : folders) sink.folder(path);
            } catch (IOException e) {
                fail(result, null, e);
            }
        }
        return result;
    }

    /** Returns false when extraction should stop. */
    private static boolean copy(ArchiveReader reader, List<String> path, Sink sink, ByteBuffer buffer,
            Progress progress, Result result) throws IOException {
        String shown = String.join("/", path);
        Output out = null;
        boolean finished = false;
        long written = 0;
        try {
            // Read before creating the file, so a wrong password leaves nothing behind.
            boolean more = reader.read(buffer);
            out = sink.file(path);
            while (more) {
                if (progress.cancelled()) {
                    result.cancelled = true;
                    return false;
                }
                progress.update(shown, reader.position());
                written += buffer.remaining();
                while (buffer.hasRemaining()) out.channel().write(buffer);
                more = reader.read(buffer);
            }
            if (reader.size >= 0 && written != reader.size) {
                throw new IOException("the archive is cut short");
            }
            Output closing = out;
            out = null;
            try {
                closing.close();
            } catch (IOException e) {
                closing.delete();
                throw e;
            }
            finished = true;
        } catch (ArchiveError e) {
            fail(result, shown, e);
            // One damaged file doesn't have to stop the rest.
            return !result.passwordNeeded;
        } catch (IOException e) {
            // Storage trouble (card full or removed) would hit every other file too.
            fail(result, shown, e);
            return false;
        } finally {
            if (!finished && out != null) {
                try {
                    out.close();
                } catch (IOException ignored) {
                    // Being deleted anyway.
                }
                out.delete();
            }
        }
        result.files++;
        result.bytes += written;
        return true;
    }

    private static void fail(Result result, String file, IOException e) {
        if (e instanceof ArchiveError && ((ArchiveError) e).kind == ArchiveError.Kind.PASSWORD) {
            result.passwordNeeded = true;
        }
        String why = e.getMessage() == null ? e.toString() : e.getMessage();
        if (why.contains("ENOSPC")) why = "There’s no space left in that folder’s storage.";
        int count = result.problems.size();
        // The error that ends an archive often repeats the one from its last file.
        if (file == null && count > 0 && result.problems.get(count - 1).endsWith(why)) return;
        result.problems.add(file == null ? why : file + ": " + why);
    }
}
