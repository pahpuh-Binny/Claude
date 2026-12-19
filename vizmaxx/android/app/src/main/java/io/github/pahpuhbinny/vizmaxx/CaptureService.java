package io.github.pahpuhbinny.vizmaxx;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

/**
 * Android requires playback capture to run inside a foreground service of type
 * "mediaProjection", with a notification the user can see. The notification
 * has a Stop button.
 */
public class CaptureService extends Service {

    static final String ACTION_START = "io.github.pahpuhbinny.vizmaxx.START";
    static final String ACTION_STOP = "io.github.pahpuhbinny.vizmaxx.STOP";
    static final String EXTRA_CODE = "code";
    static final String EXTRA_DATA = "data";
    private static final String CHANNEL = "phone_audio";
    private static final int NOTIFICATION_ID = 1;

    private boolean active;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    @SuppressWarnings("deprecation")
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || !ACTION_START.equals(intent.getAction())) {
            shutdown("off");
            return START_NOT_STICKY;
        }
        startInForeground();
        active = true;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            shutdown("error");
            return START_NOT_STICKY;
        }
        int code = intent.getIntExtra(EXTRA_CODE, 0);
        Intent data = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? intent.getParcelableExtra(EXTRA_DATA, Intent.class)
                : intent.getParcelableExtra(EXTRA_DATA);
        MediaProjection mp = null;
        try {
            MediaProjectionManager mpm = getSystemService(MediaProjectionManager.class);
            if (mpm != null && data != null) mp = mpm.getMediaProjection(code, data);
        } catch (RuntimeException ignored) {
            // consent no longer valid
        }
        if (mp == null) {
            shutdown("error");
            return START_NOT_STICKY;
        }
        mp.registerCallback(new MediaProjection.Callback() {
            @Override
            public void onStop() {
                shutdown("off");
            }
        }, new Handler(Looper.getMainLooper()));
        if (!SystemAudio.startCapture(this, mp)) {
            mp.stop();
            shutdown("error");
            return START_NOT_STICKY;
        }
        SystemAudio.notifyState("on", SystemAudio.mode());
        return START_NOT_STICKY;
    }

    private void startInForeground() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Phone audio", NotificationManager.IMPORTANCE_LOW));
        }
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 1,
                new Intent(this, CaptureService.class).setAction(ACTION_STOP),
                PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_viz)
                .setContentTitle("VizMaxx is listening to your phone's audio")
                .setContentText("Only the sound is used, to drive the visuals.")
                .setContentIntent(open)
                .addAction(new Notification.Action.Builder(
                        Icon.createWithResource(this, R.drawable.ic_stat_viz), "Stop", stop).build())
                .setOngoing(true)
                .build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTIFICATION_ID, n);
        }
    }

    private void shutdown(String state) {
        boolean wasActive = active;
        active = false;
        SystemAudio.stop();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        if (wasActive) SystemAudio.notifyState(state, "");
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        shutdown("off");
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (active) {
            active = false;
            SystemAudio.stop();
            SystemAudio.notifyState("off", "");
        }
        super.onDestroy();
    }
}
