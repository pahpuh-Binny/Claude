package io.github.pahpuhbinny.beam;

import android.Manifest;
import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

/**
 * A foreground service that keeps Beam's process running while the app is in
 * the background, so the page stays connected and incoming calls still ring.
 * During a call it also claims the camera and microphone, so your friend can
 * still hear you when you switch to another app.
 *
 * It lives exactly as long as MainActivity: closing Beam (or "Go offline")
 * stops it.
 */
public class BeamService extends Service {

    private static final String TAG = "BeamService";
    private static final String EXTRA_IN_CALL = "inCall";
    private static final String EXTRA_NAME = "name";

    private static BeamService instance;

    private boolean inCall;
    private String name = "";
    private long callStart;

    /** Starts the service, or updates it if it's already running. */
    static void update(Context ctx, boolean inCall, String name) {
        BeamService running = instance;
        if (running != null) {
            running.apply(inCall, name);
            return;
        }
        Intent intent = new Intent(ctx, BeamService.class)
                .putExtra(EXTRA_IN_CALL, inCall)
                .putExtra(EXTRA_NAME, name == null ? "" : name);
        try {
            ctx.startForegroundService(intent);
        } catch (RuntimeException e) {
            // e.g. Android refuses to start it while Beam is in the background.
            Log.w(TAG, "Couldn't start the background service", e);
        }
    }

    static void stop(Context ctx) {
        ctx.stopService(new Intent(ctx, BeamService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        boolean call = intent != null && intent.getBooleanExtra(EXTRA_IN_CALL, false);
        String who = intent != null ? intent.getStringExtra(EXTRA_NAME) : null;
        apply(call, who);
        return START_NOT_STICKY;
    }

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    void apply(boolean nowInCall, String who) {
        if (nowInCall && !inCall) callStart = System.currentTimeMillis();
        inCall = nowInCall;
        if (who != null && !who.isEmpty()) name = who;
        if (!nowInCall) name = "";

        Notification notification = Notifications.service(this, inCall, name, callStart);
        if (Build.VERSION.SDK_INT >= 34) {
            int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
            if (inCall) {
                if (granted(Manifest.permission.CAMERA)) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
                if (granted(Manifest.permission.RECORD_AUDIO)) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            }
            try {
                startForeground(Notifications.ID_SERVICE, notification, type);
                return;
            } catch (RuntimeException e) {
                // Camera/microphone types are only allowed while Beam is on screen.
                Log.w(TAG, "startForeground with type " + type + " refused", e);
            }
            try {
                startForeground(Notifications.ID_SERVICE, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } catch (RuntimeException e) {
                Log.w(TAG, "startForeground refused", e);
                stopSelf();
            }
        } else {
            try {
                startForeground(Notifications.ID_SERVICE, notification);
            } catch (RuntimeException e) {
                Log.w(TAG, "startForeground refused", e);
                stopSelf();
            }
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Swiped away from Recents: go offline.
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (instance == this) instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
