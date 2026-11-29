package io.github.pahpuhbinny.multiview.car;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.DialogInterface;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.net.DhcpInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.widget.FrameLayout;

import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import io.github.pahpuhbinny.carlink.CarClient;

/**
 * Multiview Car: plays the videos a phone running Multiview shares. The phone is the browser;
 * this is just the big screen. Video is paused whenever the GPS says the car is moving.
 */
public class MainActivity extends Activity implements ConnectScreen.Listener, LibraryScreen.Listener,
        PlayerScreen.Listener, ParkedGuard.Listener {

    private static final int CONNECT = 0;
    private static final int LIBRARY = 1;
    private static final int PLAYER = 2;

    private static final String MOVING_MESSAGE = "Parked only.\n\nThe video is paused because the car is moving.";

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService net = Executors.newSingleThreadExecutor();
    private SharedPreferences prefs;
    private FrameLayout root;
    private ConnectScreen connectScreen;
    private LibraryScreen library;
    private PlayerScreen player;
    private ParkedGuard guard;
    private AudioManager audio;
    private int mode = CONNECT;

    private CarClient client;
    private String phoneName = "";
    private CarClient.State state;
    private boolean firstState;
    private long lastCmdSeq;
    private String lastCurrent = "";
    private String playingId = "";
    private int failures;
    private boolean polling;
    private boolean confirmedParked;
    private boolean destroyed;

    // ------------------------------------------------------------------ lifecycle

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        prefs = getSharedPreferences("car", MODE_PRIVATE);
        audio = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        // Plain HTTP to a phone on your own network; don't reuse stale connections.
        System.setProperty("http.keepAlive", "false");

        root = new FrameLayout(this);
        connectScreen = new ConnectScreen(this);
        library = new LibraryScreen(this);
        player = new PlayerScreen(this);
        connectScreen.setListener(this);
        library.setListener(this);
        player.setListener(this);
        root.addView(connectScreen);
        root.addView(library);
        root.addView(player);
        setContentView(root);
        guard = new ParkedGuard(this, this);
        askForLocation();
        show(CONNECT);

        String savedHost = prefs.getString("host", "");
        connectScreen.setAddress(savedHost.length() > 0 ? savedHost : gatewayAddress());
        if (savedHost.length() > 0 && prefs.getString("token", "").length() > 0) {
            connect(savedHost, "", true);
        } else {
            connectScreen.setMessage(hint(), false);
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        guard.start();
        if (client != null) startPolling();
    }

    @Override
    protected void onStop() {
        // Another app (the car's own screens) is in front: stop the video and stop talking to the phone.
        if (mode == PLAYER) player.pause();
        guard.stop();
        polling = false;
        ui.removeCallbacks(poll);
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        destroyed = true;
        ui.removeCallbacksAndMessages(null);
        final CarClient c = client;
        player.release();
        library.release();
        guard.stop();
        if (c != null) {
            net.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        c.bye();
                    } catch (IOException ignored) {
                        // the phone is gone, or already knows
                    }
                }
            });
        }
        net.shutdown();
        super.onDestroy();
    }

    private void askForLocation() {
        // Android 6 and newer ask first; the old head unit just grants it at install.
        if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION}, 1);
        }
    }

    // ------------------------------------------------------------------ screens

    private void show(int m) {
        mode = m;
        connectScreen.setVisibility(m == CONNECT ? FrameLayout.VISIBLE : FrameLayout.GONE);
        library.setVisibility(m == LIBRARY ? FrameLayout.VISIBLE : FrameLayout.GONE);
        player.setVisibility(m == PLAYER ? FrameLayout.VISIBLE : FrameLayout.GONE);
    }

    @Override
    public void onBackPressed() {
        if (mode == PLAYER) {
            onBack();
        } else if (mode == LIBRARY) {
            onDisconnect();
        } else {
            finish();
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        // Steering wheel and dash buttons.
        if (mode == PLAYER) {
            switch (keyCode) {
                case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                    player.toggle();
                    return true;
                case KeyEvent.KEYCODE_MEDIA_PLAY:
                    player.resume();
                    return true;
                case KeyEvent.KEYCODE_MEDIA_PAUSE:
                    player.pause();
                    return true;
                case KeyEvent.KEYCODE_MEDIA_NEXT:
                    onNext();
                    return true;
                case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
                    onPrevious();
                    return true;
                default:
                    break;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    // ------------------------------------------------------------------ connecting

    /** The address of whatever this car's Wi-Fi is joined to: for a phone's hotspot, that's the phone. */
    private String gatewayAddress() {
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            DhcpInfo d = wm == null ? null : wm.getDhcpInfo();
            if (d != null && d.gateway != 0) {
                int g = d.gateway;
                return (g & 0xff) + "." + ((g >> 8) & 0xff) + "." + ((g >> 16) & 0xff) + "." + ((g >> 24) & 0xff);
            }
        } catch (RuntimeException ignored) {
            // no Wi-Fi on this unit
        }
        return "";
    }

    private String hint() {
        String g = gatewayAddress();
        return g.length() > 0
                ? "On the phone's hotspot, the phone is usually " + g + "."
                : "This car isn't on a Wi-Fi network yet. Join the phone's hotspot first.";
    }

    @Override
    public void onConnect(String address, String pin) {
        if (address.length() == 0) {
            connectScreen.setMessage("Type the phone's address.", true);
            return;
        }
        if (pin.length() != 6 && !(address.equals(prefs.getString("host", "")) && prefs.getString("token", "").length() > 0)) {
            connectScreen.setMessage("Type the 6-digit PIN shown on the phone.", true);
            return;
        }
        connect(address, pin, false);
    }

    /** Finds the phone, pairs if needed, and moves on to the library. */
    private void connect(final String host, final String pin, final boolean automatic) {
        connectScreen.setBusy(true, automatic ? "Reconnecting to the phone…" : "Looking for the phone…");
        final String savedHost = prefs.getString("host", "");
        final String savedToken = host.equals(savedHost) ? prefs.getString("token", "") : "";
        final int savedPort = prefs.getInt("port", 0);
        net.execute(new Runnable() {
            @Override
            public void run() {
                try {
                    int port = host.equals(savedHost) && savedPort > 0 ? savedPort : findPort(host);
                    CarClient c = new CarClient(host, port, savedToken);
                    CarClient.Hello hello;
                    try {
                        hello = c.hello();
                    } catch (ConnectException e) {
                        // The phone's server moved to another port: look again.
                        port = findPort(host);
                        c = new CarClient(host, port, savedToken);
                        hello = c.hello();
                    }
                    boolean paired = false;
                    if (savedToken.length() > 0) {
                        try {
                            c.state();
                            paired = true;
                        } catch (CarClient.ApiException e) {
                            if (e.status != 403) throw e;
                        }
                    }
                    if (!paired) {
                        if (pin.length() != 6) {
                            failConnect("Enter the PIN shown on the phone.", true);
                            return;
                        }
                        c.pair(pin);
                    }
                    prefs.edit().putString("host", host).putInt("port", port).putString("token", c.token()).putString("name", hello.name).apply();
                    final CarClient done = c;
                    final String name = hello.name;
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (!destroyed) onConnected(done, name);
                        }
                    });
                } catch (CarClient.ApiException e) {
                    if (e.status == 403) failConnect("That PIN isn't right. Check the phone and try again.", true);
                    else if (e.status == 429) failConnect("Too many wrong PINs. The phone locked it for a minute and made a new PIN.", true);
                    else if (e.status == 503) failConnect("Sharing is off on the phone. Tap Start sharing there.", true);
                    else failConnect("The phone said: " + e.getMessage(), true);
                } catch (UnknownHostException e) {
                    failConnect("That address doesn't look right.", true);
                } catch (SocketTimeoutException e) {
                    failConnect(unreachable(host), true);
                } catch (IOException e) {
                    failConnect(unreachable(host), true);
                }
            }
        });
    }

    private String unreachable(String host) {
        return "Can't reach the phone at " + host + ". Is the car joined to the phone's hotspot, and is sharing started?";
    }

    private void failConnect(final String message, final boolean error) {
        ui.post(new Runnable() {
            @Override
            public void run() {
                if (destroyed) return;
                connectScreen.setBusy(false, null);
                connectScreen.setMessage(message, error);
                connectScreen.clearPin();
                show(CONNECT);
            }
        });
    }

    /** Tries the phone's usual port, then the few it falls back to if that one was taken. */
    private int findPort(String host) throws IOException {
        IOException last = null;
        for (int p = CarClient.DEFAULT_PORT; p <= CarClient.DEFAULT_PORT + 10; p++) {
            CarClient c = new CarClient(host, p, "");
            c.setTimeoutMs(p == CarClient.DEFAULT_PORT ? 4000 : 1500);
            try {
                c.hello();
                return p;
            } catch (CarClient.ApiException e) {
                throw e;
            } catch (ConnectException e) {
                last = e; // nobody listening on this port: try the next
            }
        }
        throw last != null ? last : new IOException("not found");
    }

    private void onConnected(CarClient c, String name) {
        client = c;
        phoneName = name;
        failures = 0;
        firstState = true;
        state = null;
        playingId = "";
        connectScreen.setBusy(false, null);
        connectScreen.clearPin();
        library.setClient(c, name);
        library.setBanner("");
        library.setItems(new java.util.ArrayList<CarClient.Item>(), "");
        show(LIBRARY);
        startPolling();
    }

    @Override
    public void onDisconnect() {
        final CarClient c = client;
        client = null;
        polling = false;
        ui.removeCallbacks(poll);
        player.stop();
        playingId = "";
        if (c != null) {
            net.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        c.bye();
                    } catch (IOException ignored) {
                        // fine
                    }
                }
            });
        }
        connectScreen.setAddress(prefs.getString("host", ""));
        connectScreen.setMessage("Disconnected.", false);
        show(CONNECT);
    }

    // ------------------------------------------------------------------ talking to the phone

    private final Runnable poll = new Runnable() {
        @Override
        public void run() {
            if (!polling || client == null || destroyed) return;
            final CarClient c = client;
            // What the car is doing, for the phone's screen.
            final String repId = playingId;
            final String repState = repId.length() == 0 ? "idle" : player.state();
            final String repMsg = player.message();
            final int pos = player.position();
            final int dur = player.duration();
            net.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        final CarClient.State s = c.state();
                        c.report(repId, pos, dur, repState, repMsg);
                        ui.post(new Runnable() {
                            @Override
                            public void run() {
                                if (c == client) onState(s);
                            }
                        });
                    } catch (final CarClient.ApiException e) {
                        ui.post(new Runnable() {
                            @Override
                            public void run() {
                                if (c == client) onApiError(e);
                            }
                        });
                    } catch (IOException e) {
                        ui.post(new Runnable() {
                            @Override
                            public void run() {
                                if (c == client) onLinkError();
                            }
                        });
                    }
                }
            });
            if (guard.state() == ParkedGuard.UNKNOWN) guard.start(); // GPS may not have been ready (or permission just granted)
            ui.postDelayed(this, mode == PLAYER ? 1500 : 2500);
        }
    };

    private void startPolling() {
        if (polling) return;
        polling = true;
        ui.removeCallbacks(poll);
        ui.post(poll);
    }

    private void onApiError(CarClient.ApiException e) {
        if (e.status == 403) {
            // The phone stopped sharing or was restarted: the old pairing is no good.
            prefs.edit().remove("token").apply();
            client = null;
            polling = false;
            player.stop();
            playingId = "";
            connectScreen.setAddress(prefs.getString("host", ""));
            connectScreen.setMessage("The phone stopped sharing. Start it again and type the new PIN.", true);
            show(CONNECT);
        } else {
            onLinkError();
        }
    }

    private void onLinkError() {
        if (++failures >= 3) library.setBanner("Lost the phone. Retrying…");
    }

    private static CarClient.Item find(List<CarClient.Item> items, String id) {
        for (CarClient.Item it : items) if (it.id.equals(id)) return it;
        return null;
    }

    private static int indexOf(List<CarClient.Item> items, String id) {
        for (int i = 0; i < items.size(); i++) if (items.get(i).id.equals(id)) return i;
        return -1;
    }

    private void onState(CarClient.State s) {
        failures = 0;
        library.setBanner("");
        state = s;
        if (firstState) {
            // Don't act on a remote command left over from before we connected.
            lastCmdSeq = s.cmd.seq;
        }
        library.setItems(s.items, playingId);

        // The phone chose a video.
        boolean phoneChose = !s.current.equals(lastCurrent) || (firstState && s.current.length() > 0);
        lastCurrent = s.current;
        firstState = false;
        if (phoneChose && s.current.length() > 0) {
            CarClient.Item it = find(s.items, s.current);
            if (it != null) startItem(it);
        }

        if (s.cmd.seq > lastCmdSeq) {
            lastCmdSeq = s.cmd.seq;
            runCommand(s.cmd);
        }

        // The video that's playing was taken off the playlist.
        if (mode == PLAYER && find(s.items, playingId) == null) {
            player.stop();
            playingId = "";
            show(LIBRARY);
        }
    }

    private void runCommand(CarClient.Command cmd) {
        String a = cmd.action;
        if (mode != PLAYER && !a.equals("next") && !a.equals("prev")) return;
        if (a.equals("play")) player.resume();
        else if (a.equals("pause")) player.pause();
        else if (a.equals("toggle")) player.toggle();
        else if (a.equals("next")) onNext();
        else if (a.equals("prev")) onPrevious();
        else if (a.equals("seek")) player.seekTo((int) cmd.arg);
        else if (a.equals("seekBy")) player.seekBy((int) cmd.arg);
        else if (a.equals("restart")) {
            player.seekTo(0);
            player.resume();
        } else if (a.equals("stop")) onBack();
    }

    // ------------------------------------------------------------------ playing

    private void startItem(final CarClient.Item item) {
        if (guard.state() == ParkedGuard.UNKNOWN && !confirmedParked) {
            new AlertDialog.Builder(this, AlertDialog.THEME_HOLO_DARK)
                    .setTitle("Only watch while parked")
                    .setMessage("This car isn't giving Multiview Car its GPS speed, so it can't tell whether you're driving.\n\n" +
                            "Only watch video while the car is parked.")
                    .setPositiveButton("I'm parked", new DialogInterface.OnClickListener() {
                        @Override
                        public void onClick(DialogInterface d, int w) {
                            confirmedParked = true;
                            doStart(item);
                        }
                    })
                    .setNegativeButton("Cancel", null)
                    .show();
            return;
        }
        doStart(item);
    }

    private void doStart(CarClient.Item item) {
        if (client == null) return;
        playingId = item.id;
        show(PLAYER);
        if (guard.state() == ParkedGuard.MOVING) {
            player.stop();
            player.setBlocked(MOVING_MESSAGE);
            return;
        }
        player.clearBlocked();
        try {
            player.play(item.title, client.videoUrl(item.id));
        } catch (IOException e) {
            player.fail("The phone's address doesn't look right. Disconnect and type it again.");
        }
        audio.requestAudioFocus(focus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        library.setItems(state == null ? new java.util.ArrayList<CarClient.Item>() : state.items, playingId);
    }

    private final AudioManager.OnAudioFocusChangeListener focus = new AudioManager.OnAudioFocusChangeListener() {
        @Override
        public void onAudioFocusChange(int change) {
            // The car's radio or a phone call took the sound.
            if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) player.pause();
        }
    };

    @Override
    public void onPlay(CarClient.Item item) {
        startItem(item);
    }

    @Override
    public void onBack() {
        player.stop();
        playingId = "";
        audio.abandonAudioFocus(focus);
        if (state != null) library.setItems(state.items, "");
        show(LIBRARY);
    }

    @Override
    public void onNext() {
        if (state == null) return;
        int i = indexOf(state.items, playingId);
        if (i >= 0 && i + 1 < state.items.size()) startItem(state.items.get(i + 1));
        else onBack();
    }

    @Override
    public void onPrevious() {
        if (state == null) return;
        int i = indexOf(state.items, playingId);
        if (player.position() > 3000 || i <= 0) player.seekTo(0);
        else startItem(state.items.get(i - 1));
    }

    @Override
    public void onEnded() {
        onNext();
    }

    @Override
    public void onStateChanged() {
        // The next regular check-in tells the phone; nothing to do here.
    }

    // ------------------------------------------------------------------ parked-only guard

    @Override
    public void onParkedStateChanged(int s) {
        if (s == ParkedGuard.MOVING) {
            if (mode == PLAYER) player.setBlocked(MOVING_MESSAGE);
        } else if (player.isBlocked()) {
            // Stopped again: the picture comes back, but you press play yourself.
            player.clearBlocked();
        }
    }
}
