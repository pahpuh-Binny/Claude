package io.github.pahpuhbinny.multiview.car;

import android.content.Context;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.SeekBar;
import android.widget.TextView;

/** Plays one video, with big controls that hide themselves. */
final class PlayerScreen extends FrameLayout implements SurfaceHolder.Callback {

    interface Listener {
        void onBack();

        void onPrevious();

        void onNext();

        /** The video played to the end. */
        void onEnded();

        /** Playing, paused, loading or error changed. */
        void onStateChanged();
    }

    static final String LOADING = "loading";
    static final String PLAYING = "playing";
    static final String PAUSED = "paused";
    static final String ENDED = "ended";
    static final String ERROR = "error";
    static final String IDLE = "idle";

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final FrameLayout videoBox;
    private final SurfaceView surface;
    private final View controls;
    private final TextView titleView;
    private final IconView playButton;
    private final SeekBar seek;
    private final TextView position;
    private final TextView duration;
    private final ProgressBar spinner;
    private final TextView overlay;
    private final TextView overlayAction;
    private final LinearLayout overlayBox;

    private MediaPlayer mp;
    private boolean surfaceReady;
    private boolean prepared;
    private boolean wantPlay;
    private String pendingUrl;
    private int videoW;
    private int videoH;
    private String state = IDLE;
    private String message = "";
    private String blocked;
    private boolean userSeeking;
    private boolean buffering;
    private Listener listener;

    private final Runnable ticker = new Runnable() {
        @Override
        public void run() {
            updateProgress();
            ui.postDelayed(this, 500);
        }
    };
    private final Runnable hide = new Runnable() {
        @Override
        public void run() {
            if (PLAYING.equals(state)) showControls(false);
        }
    };

    PlayerScreen(Context c) {
        super(c);
        Ui.setBackground(this, new android.graphics.drawable.ColorDrawable(0xFF000000));
        videoBox = new FrameLayout(c);
        addView(videoBox, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        surface = new SurfaceView(c);
        surface.getHolder().addCallback(this);
        videoBox.addView(surface, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT, Gravity.CENTER));

        spinner = new ProgressBar(c);
        addView(spinner, new LayoutParams(Ui.dp(c, 56), Ui.dp(c, 56), Gravity.CENTER));
        spinner.setVisibility(GONE);

        // Controls
        FrameLayout ctl = new FrameLayout(c);
        controls = ctl;
        addView(ctl, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));

        LinearLayout top = new LinearLayout(c);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(Ui.dp(c, 8), Ui.dp(c, 6), Ui.dp(c, 8), Ui.dp(c, 18));
        Ui.setBackground(top, new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{0xCC000000, 0x00000000}));
        IconView back = new IconView(c, IconView.BACK);
        top.addView(back, new LinearLayout.LayoutParams(Ui.dp(c, 52), Ui.dp(c, 52)));
        titleView = Ui.text(c, "", 18, Ui.TEXT);
        titleView.setSingleLine(true);
        titleView.setEllipsize(android.text.TextUtils.TruncateAt.END);
        titleView.setPadding(Ui.dp(c, 10), 0, 0, 0);
        top.addView(titleView, new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));
        ctl.addView(top, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.TOP));

        LinearLayout mid = new LinearLayout(c);
        mid.setOrientation(LinearLayout.HORIZONTAL);
        mid.setGravity(Gravity.CENTER);
        IconView prev = new IconView(c, IconView.PREV);
        IconView rew = new IconView(c, IconView.REWIND);
        playButton = new IconView(c, IconView.PAUSE);
        IconView fwd = new IconView(c, IconView.FORWARD);
        IconView next = new IconView(c, IconView.NEXT);
        mid.addView(prev, icon(c, 64));
        mid.addView(rew, icon(c, 64));
        mid.addView(playButton, icon(c, 88));
        mid.addView(fwd, icon(c, 64));
        mid.addView(next, icon(c, 64));
        ctl.addView(mid, new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.CENTER));

        LinearLayout bottom = new LinearLayout(c);
        bottom.setOrientation(LinearLayout.HORIZONTAL);
        bottom.setGravity(Gravity.CENTER_VERTICAL);
        bottom.setPadding(Ui.dp(c, 16), Ui.dp(c, 18), Ui.dp(c, 16), Ui.dp(c, 12));
        Ui.setBackground(bottom, new GradientDrawable(GradientDrawable.Orientation.BOTTOM_TOP, new int[]{0xD9000000, 0x00000000}));
        position = Ui.text(c, "0:00", 14, Ui.TEXT);
        duration = Ui.text(c, "0:00", 14, Ui.TEXT);
        seek = new SeekBar(c);
        seek.setMax(1000);
        bottom.addView(position, new LinearLayout.LayoutParams(Ui.dp(c, 58), LayoutParams.WRAP_CONTENT));
        bottom.addView(seek, new LinearLayout.LayoutParams(0, Ui.dp(c, 40), 1f));
        bottom.addView(duration, new LinearLayout.LayoutParams(Ui.dp(c, 70), LayoutParams.WRAP_CONTENT));
        ctl.addView(bottom, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.BOTTOM));

        // Message over the picture: parked-only notice, or an error.
        overlayBox = new LinearLayout(c);
        overlayBox.setOrientation(LinearLayout.VERTICAL);
        overlayBox.setGravity(Gravity.CENTER);
        overlayBox.setPadding(Ui.dp(c, 40), Ui.dp(c, 20), Ui.dp(c, 40), Ui.dp(c, 20));
        Ui.setBackground(overlayBox, new android.graphics.drawable.ColorDrawable(0xF2000000));
        overlay = Ui.text(c, "", 20, Ui.TEXT);
        overlay.setGravity(Gravity.CENTER);
        overlayBox.addView(overlay);
        overlayAction = Ui.button(c, "Back to the list", Ui.SURFACE2, Ui.SURFACE3, Ui.TEXT, 18);
        LinearLayout.LayoutParams ap = new LinearLayout.LayoutParams(Ui.dp(c, 240), Ui.dp(c, 56));
        ap.topMargin = Ui.dp(c, 20);
        overlayBox.addView(overlayAction, ap);
        addView(overlayBox, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        overlayBox.setVisibility(GONE);
        overlayBox.setClickable(true);

        back.setOnClickListener(new OnClickListener() {
            @Override
            public void onClick(View v) {
                if (listener != null) listener.onBack();
            }
        });
        overlayAction.setOnClickListener(new OnClickListener() {
            @Override
            public void onClick(View v) {
                if (listener != null) listener.onBack();
            }
        });
        prev.setOnClickListener(new OnClickListener() {
            @Override
            public void onClick(View v) {
                if (listener != null) listener.onPrevious();
                poke();
            }
        });
        next.setOnClickListener(new OnClickListener() {
            @Override
            public void onClick(View v) {
                if (listener != null) listener.onNext();
                poke();
            }
        });
        rew.setOnClickListener(new OnClickListener() {
            @Override
            public void onClick(View v) {
                seekBy(-10000);
                poke();
            }
        });
        fwd.setOnClickListener(new OnClickListener() {
            @Override
            public void onClick(View v) {
                seekBy(10000);
                poke();
            }
        });
        playButton.setOnClickListener(new OnClickListener() {
            @Override
            public void onClick(View v) {
                toggle();
                poke();
            }
        });
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar bar, int progress, boolean fromUser) {
                if (fromUser && prepared && mp != null) position.setText(Ui.time((long) mp.getDuration() * progress / 1000));
            }

            @Override
            public void onStartTrackingTouch(SeekBar bar) {
                userSeeking = true;
                ui.removeCallbacks(hide);
            }

            @Override
            public void onStopTrackingTouch(SeekBar bar) {
                userSeeking = false;
                if (prepared && mp != null) seekTo((int) ((long) mp.getDuration() * bar.getProgress() / 1000));
                poke();
            }
        });
        ui.post(ticker);
        showControls(true);
    }

    private static LinearLayout.LayoutParams icon(Context c, int dp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(Ui.dp(c, dp), Ui.dp(c, dp));
        lp.setMargins(Ui.dp(c, 8), 0, Ui.dp(c, 8), 0);
        return lp;
    }

    void setListener(Listener l) {
        listener = l;
    }

    String state() {
        return state;
    }

    String message() {
        return message;
    }

    int position() {
        try {
            return prepared && mp != null ? mp.getCurrentPosition() : 0;
        } catch (IllegalStateException e) {
            return 0;
        }
    }

    int duration() {
        try {
            return prepared && mp != null ? Math.max(0, mp.getDuration()) : 0;
        } catch (IllegalStateException e) {
            return 0;
        }
    }

    boolean isPlaying() {
        return PLAYING.equals(state);
    }

    private void setState(String s, String m) {
        state = s;
        message = m == null ? "" : m;
        playButton.setType(PLAYING.equals(s) ? IconView.PAUSE : IconView.PLAY);
        spinner.setVisibility(LOADING.equals(s) || buffering ? VISIBLE : GONE);
        if (ERROR.equals(s)) {
            showOverlay(message.length() > 0 ? message : "Couldn't play this video.", "Back to the list");
        } else if (blocked == null) {
            overlayBox.setVisibility(GONE);
        }
        if (PLAYING.equals(s)) poke(); else showControls(true);
        if (listener != null) listener.onStateChanged();
    }

    private void showOverlay(String text, String action) {
        overlay.setText(text);
        overlayAction.setText(action);
        overlayBox.setVisibility(VISIBLE);
        showControls(false);
    }

    // ------------------------------------------------------------------ parked-only guard

    /** Stops playback and covers the picture with [reason] until [clearBlocked] is called. */
    void setBlocked(String reason) {
        blocked = reason;
        pause();
        showOverlay(reason, "Back to the list");
    }

    void clearBlocked() {
        if (blocked == null) return;
        blocked = null;
        if (!ERROR.equals(state)) overlayBox.setVisibility(GONE);
        showControls(true);
    }

    boolean isBlocked() {
        return blocked != null;
    }

    // ------------------------------------------------------------------ playback

    void play(String title, String url) {
        releasePlayer();
        titleView.setText(title);
        videoW = 0;
        videoH = 0;
        wantPlay = true;
        pendingUrl = url;
        prepared = false;
        buffering = false;
        seek.setProgress(0);
        position.setText("0:00");
        duration.setText("0:00");
        setState(LOADING, "");
        if (surfaceReady) startPending();
    }

    private void startPending() {
        final String url = pendingUrl;
        if (url == null) return;
        pendingUrl = null;
        try {
            final MediaPlayer p = new MediaPlayer();
            mp = p;
            p.setAudioStreamType(AudioManager.STREAM_MUSIC);
            p.setDisplay(surface.getHolder());
            p.setScreenOnWhilePlaying(true);
            p.setOnPreparedListener(new MediaPlayer.OnPreparedListener() {
                @Override
                public void onPrepared(MediaPlayer m) {
                    if (m != mp) return;
                    prepared = true;
                    duration.setText(Ui.time(m.getDuration()));
                    if (blocked == null && wantPlay) {
                        m.start();
                        setState(PLAYING, "");
                    } else {
                        setState(PAUSED, "");
                    }
                }
            });
            p.setOnVideoSizeChangedListener(new MediaPlayer.OnVideoSizeChangedListener() {
                @Override
                public void onVideoSizeChanged(MediaPlayer m, int w, int h) {
                    videoW = w;
                    videoH = h;
                    fit();
                }
            });
            p.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override
                public void onCompletion(MediaPlayer m) {
                    if (m != mp) return;
                    setState(ENDED, "");
                    if (listener != null) listener.onEnded();
                }
            });
            p.setOnErrorListener(new MediaPlayer.OnErrorListener() {
                @Override
                public boolean onError(MediaPlayer m, int what, int extra) {
                    if (m != mp) return true;
                    setState(ERROR, describe(what, extra));
                    return true;
                }
            });
            p.setOnInfoListener(new MediaPlayer.OnInfoListener() {
                @Override
                public boolean onInfo(MediaPlayer m, int what, int extra) {
                    if (what == MediaPlayer.MEDIA_INFO_BUFFERING_START) {
                        buffering = true;
                        spinner.setVisibility(VISIBLE);
                    } else if (what == MediaPlayer.MEDIA_INFO_BUFFERING_END) {
                        buffering = false;
                        spinner.setVisibility(LOADING.equals(state) ? VISIBLE : GONE);
                    }
                    return false;
                }
            });
            p.setDataSource(url);
            p.prepareAsync();
        } catch (Exception e) {
            setState(ERROR, "Couldn't start the video: " + e.getMessage());
        }
    }

    /** Plain-words reasons for the error codes old Android's player gives. */
    static String describe(int what, int extra) {
        if (extra == -1004) return "Couldn't read the video from the phone. Check the connection and try again.";
        if (extra == -1007 || extra == -1010) {
            return "This car's player can't play this video's format. Videos saved as H.264 MP4 work best; newer formats (HEVC, VP9, AV1) usually don't.";
        }
        if (extra == -110) return "The phone took too long to answer.";
        if (what == 100) return "The video player stopped working. Try again.";
        return "Couldn't play this video (error " + what + "/" + extra + ").";
    }

    /** Shows [text] as the reason this video can't play. */
    void fail(String text) {
        releasePlayer();
        setState(ERROR, text);
    }

    void pause() {
        wantPlay = false;
        if (mp != null && prepared && PLAYING.equals(state)) {
            try {
                mp.pause();
                setState(PAUSED, "");
            } catch (IllegalStateException ignored) {
                // already stopped
            }
        }
    }

    void resume() {
        if (blocked != null) return;
        wantPlay = true;
        if (mp != null && prepared) {
            try {
                if (ENDED.equals(state)) mp.seekTo(0);
                mp.start();
                setState(PLAYING, "");
            } catch (IllegalStateException ignored) {
                // not ready
            }
        }
    }

    void toggle() {
        if (PLAYING.equals(state)) pause(); else resume();
    }

    void seekTo(int ms) {
        if (mp == null || !prepared) return;
        try {
            mp.seekTo(Math.max(0, Math.min(ms, mp.getDuration())));
        } catch (IllegalStateException ignored) {
            // not ready
        }
        updateProgress();
    }

    void seekBy(int deltaMs) {
        seekTo(position() + deltaMs);
    }

    void stop() {
        releasePlayer();
        setState(IDLE, "");
    }

    private void releasePlayer() {
        MediaPlayer p = mp;
        mp = null;
        prepared = false;
        if (p != null) {
            try {
                p.setOnPreparedListener(null);
                p.setOnErrorListener(null);
                p.setOnCompletionListener(null);
                p.reset();
                p.release();
            } catch (RuntimeException ignored) {
                // nothing more to free
            }
        }
    }

    void release() {
        ui.removeCallbacksAndMessages(null);
        releasePlayer();
    }

    // ------------------------------------------------------------------ drawing

    private void updateProgress() {
        if (userSeeking || mp == null || !prepared) return;
        int d = duration();
        int p = position();
        position.setText(Ui.time(p));
        if (d > 0) {
            duration.setText(Ui.time(d));
            seek.setProgress((int) ((long) p * 1000 / d));
        }
    }

    private void fit() {
        int w = videoBox.getWidth();
        int h = videoBox.getHeight();
        if (w == 0 || h == 0 || videoW == 0 || videoH == 0) return;
        float scale = Math.min((float) w / videoW, (float) h / videoH);
        LayoutParams lp = (LayoutParams) surface.getLayoutParams();
        lp.width = Math.round(videoW * scale);
        lp.height = Math.round(videoH * scale);
        lp.gravity = Gravity.CENTER;
        surface.setLayoutParams(lp);
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        fit();
    }

    void showControls(boolean show) {
        controls.setVisibility(show && blocked == null && !ERROR.equals(state) ? VISIBLE : GONE);
        ui.removeCallbacks(hide);
        if (show) ui.postDelayed(hide, 4000);
    }

    /** Keeps the controls up a little longer after a touch. */
    private void poke() {
        if (controls.getVisibility() == VISIBLE) showControls(true);
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        if (e.getAction() == MotionEvent.ACTION_UP && blocked == null && !ERROR.equals(state)) {
            showControls(controls.getVisibility() != VISIBLE);
        }
        return true;
    }

    // ------------------------------------------------------------------ surface

    @Override
    public void surfaceCreated(SurfaceHolder holder) {
        surfaceReady = true;
        if (mp != null) {
            try {
                mp.setDisplay(holder);
            } catch (RuntimeException ignored) {
                // player is going away
            }
        }
        if (pendingUrl != null) startPending();
    }

    @Override
    public void surfaceChanged(SurfaceHolder holder, int format, int width, int height) {
    }

    @Override
    public void surfaceDestroyed(SurfaceHolder holder) {
        surfaceReady = false;
        if (mp != null) {
            try {
                mp.setDisplay(null);
            } catch (RuntimeException ignored) {
                // player is going away
            }
        }
    }
}
