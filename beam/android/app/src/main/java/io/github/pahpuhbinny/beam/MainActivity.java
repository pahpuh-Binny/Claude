package io.github.pahpuhbinny.beam;

import android.Manifest;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.Rational;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.webkit.WebViewAssetLoader;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

/**
 * Hosts Beam's calling screen (the web app in assets/www) in a full-screen WebView
 * and gives it what a phone app needs: camera and microphone permissions, the
 * phone's ringtone, call notifications, picture-in-picture, and a foreground
 * service so friends can still reach you while Beam is in the background.
 */
public class MainActivity extends Activity {

    private static final String TAG = "Beam";
    static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + ASSET_HOST + "/assets/www/index.html";

    static final String ACTION_ANSWER = "io.github.pahpuhbinny.beam.ANSWER";
    static final String ACTION_OPEN = "io.github.pahpuhbinny.beam.OPEN";

    private static final int REQ_STARTUP = 1;
    private static final int REQ_MEDIA = 2;
    /** How often the page is nudged to stay registered with the call server. */
    private static final long KEEP_ALIVE_MS = 15_000;

    private static WeakReference<MainActivity> current = new WeakReference<>(null);

    /** The running activity, if any. Used by notification buttons. */
    static MainActivity current() {
        return current.get();
    }

    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView webView;
    private PermissionRequest pendingMediaRequest;
    private Ringer ringer;
    private boolean resumed;
    private boolean inCall;
    private boolean ringing;
    private String ringingName = "";

    private final Runnable keepAlive = new Runnable() {
        @Override
        public void run() {
            if (webView != null) {
                webView.evaluateJavascript("window.beamKeepAlive && beamKeepAlive()", null);
            }
            handler.postDelayed(this, KEEP_ALIVE_MS);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        current = new WeakReference<>(this);
        ringer = new Ringer(this);
        Notifications.createChannels(this);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.app_background));
        webView = new WebView(this);
        webView.setBackgroundColor(getColor(R.color.app_background));
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        setUpEdgeToEdge(root);
        setUpWebView();
        webView.loadUrl(START_URL);

        requestStartupPermissions();
        BeamService.update(this, false, null);
        handler.postDelayed(keepAlive, KEEP_ALIVE_MS);
        handleIntent(getIntent());
    }

    // ------------------------------------------------------------------ layout

    /** Draw behind the system bars, then pad the content so nothing hides under them. */
    private void setUpEdgeToEdge(View root) {
        Window window = getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                // Beam is always dark, so the bar icons are always light.
                controller.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            }
            window.setNavigationBarContrastEnforced(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                int types = WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout()
                        | WindowInsets.Type.ime();
                android.graphics.Insets bars = insets.getInsets(types);
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        } else {
            root.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
                return insets.consumeSystemWindowInsets();
            });
        }
        root.requestApplyInsets();
    }

    // ------------------------------------------------------------------ WebView

    private void setUpWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);

        // Keep the page's process alive and running while Beam is in the
        // background, so incoming calls still arrive.
        webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(ASSET_HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (ASSET_HOST.equals(uri.getHost())) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) {
                    // Nothing can open it; stay put.
                }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // The page's process crashed or was killed. Start over rather than crash the app.
                Log.w(TAG, "WebView renderer gone; restarting");
                if (view == webView) {
                    ViewGroup parent = (ViewGroup) view.getParent();
                    if (parent != null) parent.removeView(view);
                    view.destroy();
                    webView = null;
                    recreate();
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> onMediaPermissionRequest(request));
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingMediaRequest == request) pendingMediaRequest = null;
            }
        });

        webView.addJavascriptInterface(new Bridge(), "BeamAndroid");
    }

    /** Sends an event to the page (see window.beamNative in app.js). */
    void sendToPage(String event) {
        if (webView != null) {
            webView.evaluateJavascript("window.beamNative && beamNative('" + event + "')", null);
        }
    }

    private void sendToPage(String event, boolean value) {
        if (webView != null) {
            webView.evaluateJavascript("window.beamNative && beamNative('" + event + "', " + value + ")", null);
        }
    }

    // ------------------------------------------------------------------ permissions

    private boolean granted(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    /** On first launch, ask for everything a call needs in one go. */
    private void requestStartupPermissions() {
        SharedPreferences prefs = getSharedPreferences("beam", MODE_PRIVATE);
        if (prefs.getBoolean("askedPermissions", false)) return;
        prefs.edit().putBoolean("askedPermissions", true).apply();

        List<String> wanted = new ArrayList<>();
        if (!granted(Manifest.permission.CAMERA)) wanted.add(Manifest.permission.CAMERA);
        if (!granted(Manifest.permission.RECORD_AUDIO)) wanted.add(Manifest.permission.RECORD_AUDIO);
        if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS)) {
            wanted.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!wanted.isEmpty()) requestPermissions(wanted.toArray(new String[0]), REQ_STARTUP);
    }

    /** The page asked for the camera and/or microphone. */
    private void onMediaPermissionRequest(PermissionRequest request) {
        Uri origin = request.getOrigin();
        if (origin == null || !ASSET_HOST.equals(origin.getHost())) {
            request.deny();
            return;
        }
        List<String> missing = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource) && !granted(Manifest.permission.CAMERA)) {
                missing.add(Manifest.permission.CAMERA);
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource) && !granted(Manifest.permission.RECORD_AUDIO)) {
                missing.add(Manifest.permission.RECORD_AUDIO);
            }
        }
        if (missing.isEmpty()) {
            grantWhatWeCan(request);
            return;
        }
        if (pendingMediaRequest != null) pendingMediaRequest.deny();
        pendingMediaRequest = request;
        requestPermissions(missing.toArray(new String[0]), REQ_MEDIA);
    }

    private void grantWhatWeCan(PermissionRequest request) {
        List<String> ok = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource) && granted(Manifest.permission.CAMERA)) {
                ok.add(resource);
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource) && granted(Manifest.permission.RECORD_AUDIO)) {
                ok.add(resource);
            }
        }
        if (ok.isEmpty()) request.deny();
        else request.grant(ok.toArray(new String[0]));
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_MEDIA && pendingMediaRequest != null) {
            grantWhatWeCan(pendingMediaRequest);
            pendingMediaRequest = null;
        } else if (requestCode == REQ_STARTUP) {
            // Re-post the status notification now that it may be allowed.
            BeamService.update(this, inCall, null);
        }
    }

    // ------------------------------------------------------------------ calls

    private void onRing(String name) {
        ringing = true;
        ringingName = name == null ? "" : name;
        ringer.start();
        if (Build.VERSION.SDK_INT >= 27) {
            // Lets the full-screen call notification show Beam over the lock screen.
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        if (!resumed) Notifications.showIncoming(this, name);
    }

    private void onStopRing() {
        ringing = false;
        ringer.stop();
        Notifications.cancelIncoming(this);
    }

    private void applyInCall(boolean on, String name) {
        inCall = on;
        Window window = getWindow();
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(on ? AudioManager.STREAM_VOICE_CALL : AudioManager.USE_DEFAULT_STREAM_TYPE);
        if (Build.VERSION.SDK_INT >= 27 && !on && !ringing) {
            setShowWhenLocked(false);
            setTurnScreenOn(false);
        }
        updatePipParams();
        BeamService.update(this, on, name);
    }

    void quit() {
        ringer.stop();
        Notifications.cancelIncoming(this);
        BeamService.stop(this);
        finishAndRemoveTask();
    }

    // ------------------------------------------------------------------ picture-in-picture

    private boolean supportsPip() {
        return getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
    }

    private PictureInPictureParams pipParams() {
        PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder()
                .setAspectRatio(new Rational(9, 16));
        if (Build.VERSION.SDK_INT >= 31) {
            // Swiping home during a call shrinks it into a floating window.
            builder.setAutoEnterEnabled(inCall);
        }
        return builder.build();
    }

    private void updatePipParams() {
        if (!supportsPip()) return;
        try {
            setPictureInPictureParams(pipParams());
        } catch (RuntimeException e) {
            Log.w(TAG, "PiP params rejected", e);
        }
    }

    private void enterPip() {
        if (supportsPip()) {
            try {
                if (enterPictureInPictureMode(pipParams())) return;
            } catch (RuntimeException e) {
                Log.w(TAG, "Couldn't enter picture-in-picture", e);
            }
        }
        moveTaskToBack(true);
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (inCall && Build.VERSION.SDK_INT < 31) enterPip();
    }

    @Override
    public void onPictureInPictureModeChanged(boolean isInPictureInPictureMode, Configuration newConfig) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig);
        sendToPage("pip", isInPictureInPictureMode);
    }

    // ------------------------------------------------------------------ lifecycle

    private void handleIntent(Intent intent) {
        if (intent != null && ACTION_ANSWER.equals(intent.getAction())) {
            sendToPage("answer");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        // The call screen is showing now, so the notifications aren't needed.
        Notifications.cancelIncoming(this);
        Notifications.cancelMissed(this);
        sendToPage("resume");
    }

    @Override
    protected void onPause() {
        resumed = false;
        // Left Beam while it's ringing: keep Answer / Decline within reach.
        if (ringing) Notifications.showIncoming(this, ringingName);
        super.onPause();
    }

    /** Back closes sheets, shrinks a call into a floating window, or sends Beam to the background (still online). */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript("window.beamNative ? beamNative('back') : 'none'", value -> {
            if ("\"handled\"".equals(value)) return;
            if ("\"call\"".equals(value)) {
                enterPip();
                return;
            }
            moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        if (current.get() == this) current = new WeakReference<>(null);
        handler.removeCallbacksAndMessages(null);
        if (ringer != null) ringer.stop();
        Notifications.cancelIncoming(this);
        if (!isChangingConfigurations()) BeamService.stop(this);
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    // ------------------------------------------------------------------ bridge

    /** Methods the page can call as window.BeamAndroid.*. They run on a background thread. */
    private final class Bridge {
        @JavascriptInterface
        public void share(String text) {
            runOnUiThread(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(send, getString(R.string.share_title)));
            });
        }

        @JavascriptInterface
        public void copy(String text) {
            runOnUiThread(() -> {
                ClipboardManager clipboard = getSystemService(ClipboardManager.class);
                if (clipboard != null) clipboard.setPrimaryClip(ClipData.newPlainText("Beam", text));
            });
        }

        @JavascriptInterface
        public void setInCall(boolean on, String name) {
            runOnUiThread(() -> applyInCall(on, name));
        }

        @JavascriptInterface
        public void startRinging(String name) {
            runOnUiThread(() -> onRing(name));
        }

        @JavascriptInterface
        public void stopRinging() {
            runOnUiThread(MainActivity.this::onStopRing);
        }

        @JavascriptInterface
        public void missedCall(String name) {
            runOnUiThread(() -> {
                if (!resumed) Notifications.showMissed(MainActivity.this, name);
            });
        }

        @JavascriptInterface
        public void quit() {
            runOnUiThread(MainActivity.this::quit);
        }
    }
}
