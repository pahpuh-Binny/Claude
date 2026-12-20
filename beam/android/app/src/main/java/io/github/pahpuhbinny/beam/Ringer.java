package io.github.pahpuhbinny.beam;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.Log;

/** Plays the phone's own ringtone and vibrates, respecting silent and vibrate mode. */
final class Ringer {

    private static final long[] VIBRATE_PATTERN = {0, 800, 800};

    private final Context context;
    private Ringtone ringtone;
    private Vibrator vibrator;

    Ringer(Context context) {
        this.context = context.getApplicationContext();
    }

    void start() {
        stop();
        AudioManager audio = context.getSystemService(AudioManager.class);
        int mode = audio != null ? audio.getRingerMode() : AudioManager.RINGER_MODE_NORMAL;

        if (mode == AudioManager.RINGER_MODE_NORMAL) {
            try {
                Uri uri = Settings.System.DEFAULT_RINGTONE_URI;
                ringtone = RingtoneManager.getRingtone(context, uri);
                if (ringtone == null) {
                    ringtone = RingtoneManager.getRingtone(context,
                            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION));
                }
                if (ringtone != null) {
                    ringtone.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
                    if (Build.VERSION.SDK_INT >= 28) ringtone.setLooping(true);
                    ringtone.play();
                }
            } catch (RuntimeException e) {
                Log.w("Beam", "Couldn't play the ringtone", e);
                ringtone = null;
            }
        }

        if (mode != AudioManager.RINGER_MODE_SILENT) {
            vibrator = context.getSystemService(Vibrator.class);
            if (vibrator != null && vibrator.hasVibrator()) {
                vibrator.vibrate(VibrationEffect.createWaveform(VIBRATE_PATTERN, 0));
            }
        }
    }

    void stop() {
        if (ringtone != null) {
            try {
                ringtone.stop();
            } catch (RuntimeException ignored) {
                // Already stopped.
            }
            ringtone = null;
        }
        if (vibrator != null) {
            vibrator.cancel();
            vibrator = null;
        }
    }
}
