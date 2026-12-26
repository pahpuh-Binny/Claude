package io.github.pahpuhbinny.unpack;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.text.format.Formatter;

import java.io.IOException;

/** Runs Job.current, and keeps going when the app is in the background. */
public final class ExtractService extends Service {
    private static final String CHANNEL = "progress";
    private static final int NOTIFICATION = 1;
    private static final int MAX_PROBLEMS_SHOWN = 50;

    private final Handler main = new Handler(Looper.getMainLooper());
    private Job job;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel(
                CHANNEL, "Extraction progress", NotificationManager.IMPORTANCE_LOW));
        Job next = Job.current;
        if (job != null) return START_NOT_STICKY;
        Notification first = notification(next);
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION, first, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIFICATION, first);
        }
        if (next == null || next.finished) {
            stopSelf();
            return START_NOT_STICKY;
        }
        job = next;
        new Thread(() -> work(next), "extract").start();
        main.postDelayed(this::refresh, 1000);
        return START_NOT_STICKY;
    }

    private void refresh() {
        if (job == null) return;
        getSystemService(NotificationManager.class).notify(NOTIFICATION, notification(job));
        main.postDelayed(this::refresh, 1000);
    }

    private Notification notification(Job j) {
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setContentIntent(open)
                .setOngoing(true);
        if (j == null) return b.setContentTitle(getString(R.string.app_name)).build();
        return b.setContentTitle(getString(R.string.extracting, j.archive))
                .setContentText(j.file)
                .setProgress(1000, (int) (j.fraction * 1000), false)
                .build();
    }

    private void work(Job j) {
        Extractor.Result total = new Extractor.Result();
        boolean many = j.archives.size() > 1;
        for (Uri uri : j.archives) {
            if (j.cancelled()) break;
            j.archive = Source.nameOf(this, uri);
            j.update("", 0);
            Extractor.Result r;
            try (Source source = Source.open(this, uri, j::cancelled);
                    ArchiveReader reader = source.reader(j.password)) {
                r = Extractor.run(reader, j.wanted,
                        new TreeSink(getContentResolver(), j.destination, SafePath.folderFor(source.name)), j);
            } catch (IOException | RuntimeException e) {
                r = new Extractor.Result();
                r.problems.add(e.getMessage() == null ? e.toString() : e.getMessage());
            }
            total.files += r.files;
            total.bytes += r.bytes;
            total.links += r.links;
            total.passwordNeeded |= r.passwordNeeded;
            for (String p : r.problems) total.problems.add(many ? j.archive + "\n" + p : p);
        }
        total.cancelled = j.cancelled();
        main.post(() -> finish(j, total, many));
    }

    private void finish(Job j, Extractor.Result r, boolean many) {
        String title = r.cancelled ? "Cancelled" : r.problems.isEmpty() ? "All done"
                : r.files > 0 ? "Finished with problems" : "Nothing was extracted";
        StringBuilder d = new StringBuilder();
        d.append(r.files == 1 ? "1 file" : r.files + " files").append(" extracted (")
                .append(Formatter.formatFileSize(this, r.bytes)).append(").");
        if (r.links > 0) {
            d.append("\n\nSkipped ").append(r.links)
                    .append(r.links == 1 ? " link" : " links").append(", which Android folders can’t store.");
        }
        if (many && r.passwordNeeded) {
            d.append("\n\nOpen password-protected archives one at a time to enter the password.");
        }
        int shown = Math.min(MAX_PROBLEMS_SHOWN, r.problems.size());
        for (int i = 0; i < shown; i++) d.append("\n\n").append(r.problems.get(i));
        if (shown < r.problems.size()) d.append("\n\n…and ").append(r.problems.size() - shown).append(" more.");
        j.title = title;
        j.detail = d.toString();
        // With nothing written yet, the screen can simply ask for the password again.
        j.passwordNeeded = r.passwordNeeded && !many && r.files == 0;
        j.finished = true;
        job = null;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    /** Android 15+ limits how long background work may run. */
    @Override
    public void onTimeout(int startId, int fgsType) {
        if (job != null) job.cancelRequested = true;
        stopSelf();
    }
}
