package io.github.pahpuhbinny.unpack;

import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;

import java.io.Closeable;
import java.io.FileDescriptor;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

import me.zhanghai.android.libarchive.Archive;
import me.zhanghai.android.libarchive.ArchiveEntry;
import me.zhanghai.android.libarchive.ArchiveException;

/** Walks through the entries of one archive, front to back, using libarchive. */
final class ArchiveReader implements Closeable {
    private static final int BLOCK = 256 * 1024;
    private static final int MAX_BAD_HEADERS = 1000;

    private final FileDescriptor fd;
    private final int rawFd;
    private final String archiveName;
    private final byte[] password;
    private final long length;
    private long archive;
    private long entry;
    private String singleFileName;
    private ArchiveException headerError;

    String path;
    long size; // -1 when the archive doesn't say
    boolean directory;
    boolean regular;
    boolean encrypted;

    /** The descriptor must be seekable; the caller keeps ownership of it. */
    ArchiveReader(FileDescriptor fd, int rawFd, String archiveName, String password) throws IOException {
        this.fd = fd;
        this.rawFd = rawFd;
        this.archiveName = archiveName;
        this.password = password == null || password.isEmpty()
                ? null : password.getBytes(StandardCharsets.UTF_8);
        this.length = seek(0, OsConstants.SEEK_END);
        try {
            try {
                open(false);
            } catch (ArchiveError e) {
                if (!retryAsSingleFile()) throw e;
            }
            entry = ArchiveEntry.new1();
        } catch (IOException e) {
            close();
            throw e;
        }
    }

    private void open(boolean raw) throws IOException {
        seek(0, OsConstants.SEEK_SET);
        archive = Archive.readNew();
        try {
            Archive.setCharset(archive, "UTF-8".getBytes(StandardCharsets.US_ASCII));
            Archive.readSupportFilterAll(archive);
            if (raw) {
                Archive.readSupportFormatRaw(archive);
            } else {
                Archive.readSupportFormatZip(archive);
                Archive.readSupportFormat7zip(archive);
                Archive.readSupportFormatRar(archive);
                Archive.readSupportFormatRar5(archive);
                Archive.readSupportFormatTar(archive);
                Archive.readSupportFormatCab(archive);
                Archive.readSupportFormatIso9660(archive);
                Archive.readSupportFormatCpio(archive);
                Archive.readSupportFormatLha(archive);
            }
            if (password != null) Archive.readAddPassphrase(archive, password);
            Archive.readOpenFd(archive, rawFd, BLOCK);
        } catch (ArchiveException e) {
            throw explain(e);
        }
    }

    /** Moves to the next entry and fills in the public fields. False at the end. */
    boolean next() throws IOException {
        for (int bad = 0; ; bad++) {
            try {
                if (Archive.readNextHeader2(archive, entry) == 0) return false;
            } catch (ArchiveException e) {
                if (isDead(e) || bad >= MAX_BAD_HEADERS) throw explain(e);
                headerError = e;
                // Warnings (an odd timestamp, say) still leave a usable entry. After
                // anything worse there is none, and the next call reports a dead archive.
                if (ArchiveEntry.pathnameUtf8(entry) == null && ArchiveEntry.pathname(entry) == null) continue;
            }
            readEntry();
            return true;
        }
    }

    /** "notes.txt.gz" is a compressed file, not an archive: treat it as one entry. */
    private boolean retryAsSingleFile() throws IOException {
        String name = SafePath.singleFileName(archiveName);
        if (name == null) return false;
        free();
        singleFileName = name;
        open(true);
        return true;
    }

    private void readEntry() throws IOException {
        if (singleFileName != null) {
            // Without a compression filter this is just an unknown file with a .gz name.
            if (Archive.filterCount(archive) < 2) {
                throw new ArchiveError(ArchiveError.Kind.OTHER, NOT_AN_ARCHIVE, null);
            }
            path = singleFileName;
            size = -1;
            directory = false;
            regular = true;
            encrypted = false;
            return;
        }
        path = ArchiveEntry.pathnameUtf8(entry);
        if (path == null) path = decode(ArchiveEntry.pathname(entry));
        size = ArchiveEntry.sizeIsSet(entry) ? ArchiveEntry.size(entry) : -1;
        int type = ArchiveEntry.filetype(entry);
        directory = type == ArchiveEntry.AE_IFDIR;
        // Some tools leave the type out; those entries are ordinary files.
        regular = (type == ArchiveEntry.AE_IFREG || type == 0)
                && ArchiveEntry.hardlinkUtf8(entry) == null && ArchiveEntry.hardlink(entry) == null;
        encrypted = ArchiveEntry.isEncrypted(entry);
    }

    /** Fills the (direct) buffer from the current entry. False once the entry is finished. */
    boolean read(ByteBuffer buffer) throws IOException {
        buffer.clear();
        // libarchive's RAR5 reader runs into the next entry if asked for an empty file's data.
        if (size == 0) {
            buffer.flip();
            return false;
        }
        try {
            Archive.readData(archive, buffer);
        } catch (ArchiveException e) {
            throw explain(e);
        }
        buffer.flip();
        return buffer.hasRemaining();
    }

    /**
     * True once libarchive has given up on this archive. The exception's code is an
     * errno, not a severity, so the only sign is libarchive refusing the next call.
     */
    private static boolean isDead(ArchiveException e) {
        return e.getMessage() != null && e.getMessage().contains("in state 'fatal'");
    }

    /** How far through the archive file we are, from 0 to 1. */
    float position() {
        try {
            return length <= 0 ? 0 : Math.min(1f, (float) seek(0, OsConstants.SEEK_CUR) / length);
        } catch (IOException e) {
            return 0;
        }
    }

    private long seek(long offset, int whence) throws IOException {
        try {
            return Os.lseek(fd, offset, whence);
        } catch (ErrnoException e) {
            throw new IOException("Can’t read this file.", e);
        }
    }

    private static String decode(byte[] bytes) {
        if (bytes == null) return "unnamed";
        try {
            CharBuffer s = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes));
            return s.toString();
        } catch (CharacterCodingException e) {
            // Old DOS zips use code page 437.
            Charset dos = Charset.isSupported("IBM437") ? Charset.forName("IBM437") : StandardCharsets.ISO_8859_1;
            return new String(bytes, dos);
        }
    }

    private static final String NOT_AN_ARCHIVE =
            "This isn’t an archive Unpack can read. It opens ZIP, 7z, RAR, TAR, GZ, BZ2, XZ, ZST, CAB, ISO, CPIO and LHA files.";

    private IOException explain(ArchiveException e) {
        // "Already failed" is no help; say what went wrong in the first place.
        if (isDead(e) && headerError != null) e = headerError;
        String m = e.getMessage() == null ? "" : e.getMessage();
        String lower = m.toLowerCase(Locale.ROOT);
        if (lower.contains("passphrase")) {
            return new ArchiveError(ArchiveError.Kind.PASSWORD, "This archive needs the right password.", e);
        }
        if (lower.contains("encrypt") || lower.contains("crypto")) {
            return new ArchiveError(ArchiveError.Kind.OTHER,
                    "This archive is encrypted. Unpack can only open password-protected ZIP files, not RAR or 7z.", e);
        }
        if (lower.contains("unrecognized archive format")) {
            return new ArchiveError(ArchiveError.Kind.OTHER, NOT_AN_ARCHIVE, e);
        }
        if (archiveName.toLowerCase(Locale.ROOT).matches(".*(\\.part\\d+\\.rar|\\.r\\d\\d|\\.z\\d\\d|\\.\\d{3})$")) {
            return new ArchiveError(ArchiveError.Kind.OTHER,
                    "This is one part of a split archive. Unpack can’t join split archives yet.", e);
        }
        return new ArchiveError(ArchiveError.Kind.OTHER, "The archive is damaged or incomplete (" + m + ").", e);
    }

    private void free() {
        if (archive == 0) return;
        try {
            Archive.readFree(archive);
        } catch (ArchiveException ignored) {
            // Nothing left to release.
        }
        archive = 0;
    }

    @Override
    public void close() {
        if (entry != 0) ArchiveEntry.free(entry);
        entry = 0;
        free();
    }
}
