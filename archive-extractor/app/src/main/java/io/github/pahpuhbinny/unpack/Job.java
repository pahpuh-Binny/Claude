package io.github.pahpuhbinny.unpack;

import android.net.Uri;

import java.util.List;
import java.util.Set;

/** One extraction, shared between the screen and the background service. */
final class Job implements Extractor.Progress {
    final List<Uri> archives;
    final Uri destination;
    final Set<Integer> wanted; // null for everything
    final String password;

    volatile String archive = "";
    volatile String file = "";
    volatile float fraction;
    volatile boolean cancelRequested;

    /** Set on the main thread when the job ends. */
    boolean finished;
    boolean passwordNeeded;
    String title;
    String detail;

    /** The running or most recently finished job. Main thread only. */
    static Job current;

    Job(List<Uri> archives, Uri destination, Set<Integer> wanted, String password) {
        this.archives = archives;
        this.destination = destination;
        this.wanted = wanted;
        this.password = password;
    }

    @Override
    public void update(String file, float fraction) {
        this.file = file;
        this.fraction = fraction;
    }

    @Override
    public boolean cancelled() {
        return cancelRequested;
    }
}
