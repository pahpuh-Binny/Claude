package io.github.pahpuhbinny.vizmaxx;

import androidx.annotation.RequiresApi;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioPlaybackCaptureConfiguration;
import android.media.AudioRecord;
import android.media.audiofx.Visualizer;
import android.media.projection.MediaProjection;
import android.os.Build;
import android.os.SystemClock;
import android.util.Base64;

/**
 * "Phone audio": listens to what other apps are playing so the visuals can react to it.
 *
 * Android 10+ uses playback capture (the official way, needs the user's screen-capture
 * consent). Apps can opt out of being captured; when music is playing but the capture
 * stays silent, this falls back to the output-mix Visualizer where the device allows it.
 * Android 8 and 9 only have the Visualizer.
 *
 * The page polls {@link #frame()} once per animation frame and gets the latest samples.
 */
final class SystemAudio {

    interface Listener {
        void onState(String state, String detail);
    }

    static final int RATE = 48000;
    private static final int N = 2048;

    private static final Object lock = new Object();
    private static final short[] ring = new short[N];
    private static final byte[] out = new byte[N * 2];
    private static int writePos = 0;

    private static AudioRecord record;
    private static Thread reader;
    private static volatile boolean running;
    private static MediaProjection projection;
    private static Visualizer visualizer;
    private static byte[] vizBytes;
    private static boolean vizFailed;
    private static volatile long lastSound;
    private static volatile String mode = "off";
    private static AudioManager audioManager;
    static volatile Listener listener;

    private SystemAudio() {}

    static String mode() {
        return mode;
    }

    static void notifyState(String state, String detail) {
        Listener l = listener;
        if (l != null) l.onState(state, detail);
    }

    /** Starts playback capture. Must run after the media projection's foreground service has started. */
    @RequiresApi(Build.VERSION_CODES.Q)
    static synchronized boolean startCapture(Context ctx, MediaProjection mp) {
        stop();
        audioManager = ctx.getSystemService(AudioManager.class);
        AudioRecord r = null;
        try {
            AudioPlaybackCaptureConfiguration cfg = new AudioPlaybackCaptureConfiguration.Builder(mp)
                    .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                    .addMatchingUsage(AudioAttributes.USAGE_GAME)
                    .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                    .build();
            AudioFormat fmt = new AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(RATE)
                    .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
                    .build();
            int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            r = new AudioRecord.Builder()
                    .setAudioFormat(fmt)
                    .setBufferSizeInBytes(Math.max(min, N * 4))
                    .setAudioPlaybackCaptureConfig(cfg)
                    .build();
            if (r.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("not initialised");
            r.startRecording();
        } catch (SecurityException | IllegalStateException | IllegalArgumentException | UnsupportedOperationException e) {
            if (r != null) r.release();
            return false;
        }
        record = r;
        projection = mp;
        running = true;
        lastSound = SystemClock.elapsedRealtime();
        mode = "capture";
        final AudioRecord rec = r;
        reader = new Thread(() -> readLoop(rec), "VizMaxx phone audio");
        reader.start();
        return true;
    }

    /** Android 8 and 9: listen to the output mix only. */
    static synchronized boolean startMix(Context ctx) {
        stop();
        audioManager = ctx.getSystemService(AudioManager.class);
        if (!ensureVisualizer()) return false;
        mode = "mix";
        return true;
    }

    private static void readLoop(AudioRecord rec) {
        short[] buf = new short[1024];
        while (running) {
            int n = rec.read(buf, 0, buf.length);
            if (n < 0) break;
            if (n == 0) continue;
            long sum = 0;
            synchronized (lock) {
                for (int i = 0; i < n; i++) {
                    ring[writePos] = buf[i];
                    writePos = (writePos + 1) % N;
                    sum += Math.abs(buf[i]);
                }
            }
            if (sum / n > 40) lastSound = SystemClock.elapsedRealtime();
        }
    }

    private static boolean ensureVisualizer() {
        if (visualizer != null) return true;
        if (vizFailed) return false;
        try {
            Visualizer v = new Visualizer(0);
            v.setEnabled(false);
            int size = Math.min(1024, Visualizer.getCaptureSizeRange()[1]);
            v.setCaptureSize(size);
            v.setScalingMode(Visualizer.SCALING_MODE_NORMALIZED);
            v.setEnabled(true);
            vizBytes = new byte[size];
            visualizer = v;
            return true;
        } catch (RuntimeException e) {
            vizFailed = true;
            return false;
        }
    }

    private static void releaseVisualizer() {
        if (visualizer != null) {
            try {
                visualizer.setEnabled(false);
                visualizer.release();
            } catch (RuntimeException ignored) {
                // already gone
            }
            visualizer = null;
        }
    }

    /**
     * The latest samples as "sampleRate;base64 of 16-bit little-endian mono PCM",
     * or an empty string when nothing is listening.
     */
    static synchronized String frame() {
        if ("off".equals(mode)) return "";
        boolean useViz;
        if (record != null) {
            long quiet = SystemClock.elapsedRealtime() - lastSound;
            useViz = quiet > 2500 && audioManager != null && audioManager.isMusicActive() && ensureVisualizer();
        } else {
            useViz = visualizer != null;
        }
        if (useViz) {
            try {
                if (visualizer.getWaveForm(vizBytes) == Visualizer.SUCCESS) {
                    int len = vizBytes.length;
                    for (int i = 0; i < len; i++) {
                        int s = ((vizBytes[i] & 0xff) - 128) << 8;
                        out[2 * i] = (byte) s;
                        out[2 * i + 1] = (byte) (s >> 8);
                    }
                    int rate = visualizer.getSamplingRate() / 1000;
                    return rate + ";" + Base64.encodeToString(out, 0, len * 2, Base64.NO_WRAP);
                }
            } catch (RuntimeException ignored) {
                // fall through to the capture buffer
            }
        }
        synchronized (lock) {
            for (int i = 0; i < N; i++) {
                short s = ring[(writePos + i) % N];
                out[2 * i] = (byte) s;
                out[2 * i + 1] = (byte) (s >> 8);
            }
        }
        return RATE + ";" + Base64.encodeToString(out, 0, N * 2, Base64.NO_WRAP);
    }

    static synchronized void stop() {
        running = false;
        AudioRecord r = record;
        record = null;
        if (r != null) {
            try {
                r.stop();
            } catch (IllegalStateException ignored) {
                // not recording
            }
            Thread t = reader;
            if (t != null) {
                try {
                    t.join(300);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                }
            }
            r.release();
        }
        reader = null;
        releaseVisualizer();
        vizFailed = false;
        MediaProjection p = projection;
        projection = null;
        if (p != null) {
            try {
                p.stop();
            } catch (RuntimeException ignored) {
                // already stopped
            }
        }
        synchronized (lock) {
            java.util.Arrays.fill(ring, (short) 0);
        }
        mode = "off";
    }
}
