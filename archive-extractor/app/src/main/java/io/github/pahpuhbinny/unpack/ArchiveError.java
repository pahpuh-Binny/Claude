package io.github.pahpuhbinny.unpack;

import java.io.IOException;

/** A problem with an archive, worded for the person using the app. */
final class ArchiveError extends IOException {
    enum Kind { PASSWORD, OTHER }

    final Kind kind;

    ArchiveError(Kind kind, String message, Throwable cause) {
        super(message, cause);
        this.kind = kind;
    }
}
