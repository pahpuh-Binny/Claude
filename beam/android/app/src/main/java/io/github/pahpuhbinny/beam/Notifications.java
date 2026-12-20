package io.github.pahpuhbinny.beam;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.drawable.Icon;
import android.os.Build;

import java.util.Arrays;

/** Beam's notifications: incoming call, missed call, and the "Beam is on" / "On a call" status. */
final class Notifications {

    static final String CH_CALLS = "calls";
    static final String CH_MISSED = "missed";
    static final String CH_STATUS = "status";

    static final int ID_SERVICE = 1;
    static final int ID_INCOMING = 2;
    static final int ID_MISSED = 3;

    private Notifications() {}

    static void createChannels(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel calls = new NotificationChannel(CH_CALLS,
                ctx.getString(R.string.channel_calls), NotificationManager.IMPORTANCE_HIGH);
        // Beam plays your ringtone and vibrates itself, so the channel stays quiet.
        calls.setSound(null, null);
        calls.enableVibration(false);
        calls.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);

        NotificationChannel missed = new NotificationChannel(CH_MISSED,
                ctx.getString(R.string.channel_missed), NotificationManager.IMPORTANCE_DEFAULT);

        NotificationChannel status = new NotificationChannel(CH_STATUS,
                ctx.getString(R.string.channel_status), NotificationManager.IMPORTANCE_LOW);
        status.setShowBadge(false);

        nm.createNotificationChannels(Arrays.asList(calls, missed, status));
    }

    private static PendingIntent openApp(Context ctx, String action, int requestCode) {
        Intent intent = new Intent(ctx, MainActivity.class)
                .setAction(action)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, requestCode, intent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static PendingIntent broadcast(Context ctx, String action, int requestCode) {
        Intent intent = new Intent(ctx, CallActionReceiver.class).setAction(action);
        return PendingIntent.getBroadcast(ctx, requestCode, intent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification.Action action(Context ctx, int label, PendingIntent intent) {
        return new Notification.Action.Builder((Icon) null, ctx.getString(label), intent).build();
    }

    private static boolean allowed(Context ctx) {
        return Build.VERSION.SDK_INT < 33
                || ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    private static void post(Context ctx, int id, Notification notification) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null && allowed(ctx)) nm.notify(id, notification);
    }

    private static void cancel(Context ctx, int id) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(id);
    }

    /** Shown when a call comes in while Beam isn't on screen. Can wake the phone. */
    static void showIncoming(Context ctx, String name) {
        PendingIntent open = openApp(ctx, MainActivity.ACTION_OPEN, 1);
        Notification notification = new Notification.Builder(ctx, CH_CALLS)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(ctx.getColor(R.color.accent))
                .setContentTitle(name)
                .setContentText(ctx.getString(R.string.incoming_call))
                .setCategory(Notification.CATEGORY_CALL)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setContentIntent(open)
                .setFullScreenIntent(open, true)
                .addAction(action(ctx, R.string.decline, broadcast(ctx, CallActionReceiver.ACTION_DECLINE, 2)))
                .addAction(action(ctx, R.string.answer, openApp(ctx, MainActivity.ACTION_ANSWER, 3)))
                .build();
        post(ctx, ID_INCOMING, notification);
    }

    static void cancelIncoming(Context ctx) {
        cancel(ctx, ID_INCOMING);
    }

    static void showMissed(Context ctx, String name) {
        Notification.Builder builder = new Notification.Builder(ctx, CH_MISSED)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(ctx.getColor(R.color.accent))
                .setContentTitle(ctx.getString(R.string.missed_call))
                .setContentText(name)
                .setAutoCancel(true)
                .setContentIntent(openApp(ctx, MainActivity.ACTION_OPEN, 7));
        if (Build.VERSION.SDK_INT >= 31) builder.setCategory(Notification.CATEGORY_MISSED_CALL);
        post(ctx, ID_MISSED, builder.build());
    }

    static void cancelMissed(Context ctx) {
        cancel(ctx, ID_MISSED);
    }

    /** The foreground service's notification: "Beam is on", or "On a video call" with Hang up. */
    static Notification service(Context ctx, boolean inCall, String name, long callStart) {
        Notification.Builder builder = new Notification.Builder(ctx, CH_STATUS)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(ctx.getColor(R.color.accent))
                .setOngoing(true)
                .setContentIntent(openApp(ctx, MainActivity.ACTION_OPEN, 4));
        if (inCall) {
            builder.setContentTitle(name == null || name.isEmpty()
                            ? ctx.getString(R.string.in_call_title)
                            : ctx.getString(R.string.in_call_with, name))
                    .setContentText(ctx.getString(R.string.in_call_text))
                    .setCategory(Notification.CATEGORY_CALL)
                    .setShowWhen(true)
                    .setWhen(callStart)
                    .setUsesChronometer(true)
                    .addAction(action(ctx, R.string.hang_up, broadcast(ctx, CallActionReceiver.ACTION_HANGUP, 5)));
        } else {
            builder.setContentTitle(ctx.getString(R.string.status_title))
                    .setContentText(ctx.getString(R.string.status_text))
                    .setCategory(Notification.CATEGORY_SERVICE)
                    .setShowWhen(false)
                    .addAction(action(ctx, R.string.go_offline, broadcast(ctx, CallActionReceiver.ACTION_QUIT, 6)));
        }
        if (Build.VERSION.SDK_INT >= 31) {
            builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        }
        return builder.build();
    }
}
