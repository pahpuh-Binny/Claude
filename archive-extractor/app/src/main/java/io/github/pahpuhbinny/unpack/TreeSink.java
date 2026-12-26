package io.github.pahpuhbinny.unpack;

import android.content.ContentResolver;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;

import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.channels.WritableByteChannel;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Writes into a new folder inside one the person picked. Android gives the new
 * folder a different name if one already exists, so nothing is ever overwritten.
 */
final class TreeSink implements Extractor.Sink {
    private final ContentResolver resolver;
    private final Uri tree;
    private final String folderName;
    private final Map<List<String>, Uri> folders = new HashMap<>();

    TreeSink(ContentResolver resolver, Uri tree, String folderName) {
        this.resolver = resolver;
        this.tree = tree;
        this.folderName = folderName;
    }

    @Override
    public void folder(List<String> path) throws IOException {
        folderUri(path);
    }

    private Uri folderUri(List<String> path) throws IOException {
        Uri uri = folders.get(path);
        if (uri != null) return uri;
        Uri parent;
        String name;
        if (path.isEmpty()) {
            parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
            name = folderName;
        } else {
            parent = folderUri(path.subList(0, path.size() - 1));
            name = path.get(path.size() - 1);
        }
        uri = create(parent, Document.MIME_TYPE_DIR, name);
        folders.put(new ArrayList<>(path), uri);
        return uri;
    }

    private Uri create(Uri parent, String type, String name) throws IOException {
        try {
            Uri uri = DocumentsContract.createDocument(resolver, parent, type, name);
            if (uri != null) return uri;
        } catch (FileNotFoundException | RuntimeException e) {
            throw new IOException("Couldn’t create “" + name + "”. The storage may be full, read-only or removed.", e);
        }
        throw new IOException("Couldn’t create “" + name + "”. The storage may be full, read-only or removed.");
    }

    @Override
    public Extractor.Output file(List<String> path) throws IOException {
        Uri parent = folderUri(path.subList(0, path.size() - 1));
        Uri uri = create(parent, "application/octet-stream", path.get(path.size() - 1));
        ParcelFileDescriptor pfd;
        try {
            pfd = resolver.openFileDescriptor(uri, "w");
        } catch (RuntimeException e) {
            throw new IOException("Couldn’t write to that folder.", e);
        }
        if (pfd == null) throw new IOException("Couldn’t write to that folder.");
        FileOutputStream stream = new ParcelFileDescriptor.AutoCloseOutputStream(pfd);
        FileChannel channel = stream.getChannel();
        return new Extractor.Output() {
            @Override
            public WritableByteChannel channel() {
                return channel;
            }

            @Override
            public void close() throws IOException {
                stream.close();
            }

            @Override
            public void delete() {
                try {
                    DocumentsContract.deleteDocument(resolver, uri);
                } catch (FileNotFoundException | RuntimeException ignored) {
                    // Already gone, or the card was removed.
                }
            }
        };
    }
}
