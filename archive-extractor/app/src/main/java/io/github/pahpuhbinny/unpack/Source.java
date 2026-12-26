package io.github.pahpuhbinny.unpack;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;

import java.io.Closeable;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.function.BooleanSupplier;

/** An archive the person picked, opened so that libarchive can seek in it. */
final class Source implements Closeable {
    final String name;
    private final ParcelFileDescriptor pfd;

    private Source(String name, ParcelFileDescriptor pfd) {
        this.name = name;
        this.pfd = pfd;
    }

    static Source open(Context context, Uri uri, BooleanSupplier cancelled) throws IOException {
        ContentResolver resolver = context.getContentResolver();
        String name = nameOf(context, uri);
        ParcelFileDescriptor pfd;
        try {
            pfd = resolver.openFileDescriptor(uri, "r");
        } catch (RuntimeException e) {
            throw new IOException("Unpack no longer has access to this file. Pick it again.", e);
        }
        if (pfd == null) throw new IOException("Can’t read this file.");
        try {
            Os.lseek(pfd.getFileDescriptor(), 0, OsConstants.SEEK_CUR);
            return new Source(name, pfd);
        } catch (ErrnoException notSeekable) {
            // Cloud apps may stream the file instead. Keep a temporary copy.
            return new Source(name, copy(context, pfd, cancelled));
        }
    }

    private static ParcelFileDescriptor copy(Context context, ParcelFileDescriptor from,
            BooleanSupplier cancelled) throws IOException {
        File temp = File.createTempFile("archive", null, context.getCacheDir());
        try {
            try (InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(from);
                    OutputStream out = new FileOutputStream(temp)) {
                byte[] buffer = new byte[128 * 1024];
                for (int n; (n = in.read(buffer)) > 0; ) {
                    if (cancelled.getAsBoolean()) throw new IOException("Cancelled.");
                    out.write(buffer, 0, n);
                }
            }
            return ParcelFileDescriptor.open(temp, ParcelFileDescriptor.MODE_READ_ONLY);
        } finally {
            // The open descriptor keeps the data readable; the space is freed on close.
            temp.delete();
        }
    }

    ArchiveReader reader(String password) throws IOException {
        return new ArchiveReader(pfd.getFileDescriptor(), pfd.getFd(), name, password);
    }

    static String nameOf(Context context, Uri uri) {
        try (Cursor c = context.getContentResolver().query(
                uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (RuntimeException ignored) {
            // Fall back to the address.
        }
        String last = uri.getLastPathSegment();
        return last == null ? "archive" : last.substring(last.lastIndexOf('/') + 1);
    }

    @Override
    public void close() throws IOException {
        pfd.close();
    }
}
