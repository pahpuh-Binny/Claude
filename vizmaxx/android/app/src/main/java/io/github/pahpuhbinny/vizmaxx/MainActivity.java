package io.github.pahpuhbinny.vizmaxx;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.media.projection.MediaProjectionConfig;
import android.media.projection.MediaProjectionManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Hosts the VizMaxx web app full screen in a WebView.
 *
 * The pages ship inside the APK (assets/www) and are served from
 * https://appassets.androidplatform.net. That address counts as a secure
 * origin, which the browser requires before it will open the camera and mic.
 */
public class MainActivity extends Activity {

    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + ASSET_HOST + "/assets/www/index.html";
    private static final int REQ_MEDIA = 1;
    private static final int REQ_FILES = 2;
    private static final int REQ_SYS = 3;
    private static final int REQ_PROJECTION = 4;

    private WebView webView;
    private PermissionRequest pendingPermission;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // A visualizer is watched, not touched: keep the screen awake while it is open.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        SystemAudio.listener = (state, detail) -> runOnUiThread(() -> sendSys(state, detail));

        createWebView();
        goImmersive();

        // Android 13+ delivers the back gesture through a callback (and Android 16 only that way).
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(START_URL);
        }
    }

    /** Hide the status and navigation bars; a swipe from the edge shows them for a moment. */
    @SuppressWarnings("deprecation")
    private void goImmersive() {
        Window window = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.systemBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            window.getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) goImmersive();
    }

    private void createWebView() {
        webView = new WebView(this);
        webView.setBackgroundColor(Color.BLACK);
        setContentView(webView);
        setUpWebView();
    }

    private void setUpWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setSupportZoom(false);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .setDomain(ASSET_HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            /** The page's renderer crashed or Android reclaimed it for memory: start over with a fresh page. */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view != webView) return true;
                webView = null;
                view.destroy();
                createWebView();
                webView.loadUrl(START_URL);
                return true;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (ASSET_HOST.equals(uri.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) {
                    // No app can open it; stay put.
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> handlePermission(request));
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                if (request == pendingPermission) pendingPermission = null;
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                return openFilePicker(callback, params);
            }
        });

        webView.addJavascriptInterface(new NativeBridge(), "VizMaxxAndroid");
    }

    /* ---------- Camera and microphone ---------- */

    private void handlePermission(PermissionRequest request) {
        Uri origin = request.getOrigin();
        if (origin == null || !ASSET_HOST.equals(origin.getHost())) {
            request.deny();
            return;
        }
        List<String> needed = new ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && !has(Manifest.permission.CAMERA)) {
                needed.add(Manifest.permission.CAMERA);
            } else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && !has(Manifest.permission.RECORD_AUDIO)) {
                needed.add(Manifest.permission.RECORD_AUDIO);
            }
        }
        if (needed.isEmpty()) {
            grantAllowed(request);
            return;
        }
        if (pendingPermission != null) pendingPermission.deny();
        pendingPermission = request;
        requestPermissions(needed.toArray(new String[0]), REQ_MEDIA);
    }

    private boolean has(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    private void grantAllowed(PermissionRequest request) {
        List<String> ok = new ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r) && has(Manifest.permission.CAMERA)) ok.add(r);
            else if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r) && has(Manifest.permission.RECORD_AUDIO)) ok.add(r);
        }
        if (ok.isEmpty()) request.deny();
        else request.grant(ok.toArray(new String[0]));
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode == REQ_MEDIA && pendingPermission != null) {
            grantAllowed(pendingPermission);
            pendingPermission = null;
        } else if (requestCode == REQ_SYS) {
            if (has(Manifest.permission.RECORD_AUDIO)) continueSystemAudio();
            else sendSys("denied", "mic");
        }
    }

    /* ---------- Opening music, video and pictures ---------- */

    private boolean openFilePicker(ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = callback;

        List<String> mimes = new ArrayList<>();
        for (String t : params.getAcceptTypes()) {
            if (t == null) continue;
            for (String part : t.split(",")) {
                String m = part.trim();
                if (m.contains("/")) mimes.add(m);
            }
        }
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        if (mimes.size() == 1) {
            intent.setType(mimes.get(0));
        } else {
            intent.setType("*/*");
            if (!mimes.isEmpty()) intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0]));
        }
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,
                params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
        try {
            startActivityForResult(Intent.createChooser(intent, "Choose files"), REQ_FILES);
            return true;
        } catch (ActivityNotFoundException e) {
            fileCallback = null;
            return false;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_PROJECTION) {
            onProjectionResult(resultCode, data);
            return;
        }
        if (requestCode != REQ_FILES || fileCallback == null) return;
        Uri[] result = null;
        if (resultCode == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null && clip.getItemCount() > 0) {
                result = new Uri[clip.getItemCount()];
                for (int i = 0; i < result.length; i++) result[i] = clip.getItemAt(i).getUri();
            } else if (data.getData() != null) {
                result = new Uri[]{data.getData()};
            }
        }
        fileCallback.onReceiveValue(result);
        fileCallback = null;
    }

    /* ---------- Phone audio: visualize what other apps play ---------- */

    private void beginSystemAudio() {
        List<String> needed = new ArrayList<>();
        if (!has(Manifest.permission.RECORD_AUDIO)) needed.add(Manifest.permission.RECORD_AUDIO);
        // Android 13+ hides the service's notification (and its Stop button) without this; asking is optional.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !has(Manifest.permission.POST_NOTIFICATIONS)) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (needed.isEmpty()) continueSystemAudio();
        else requestPermissions(needed.toArray(new String[0]), REQ_SYS);
    }

    private void continueSystemAudio() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            if (SystemAudio.startMix(this)) sendSys("on", "mix");
            else sendSys("error", "mix");
            return;
        }
        MediaProjectionManager mpm = getSystemService(MediaProjectionManager.class);
        if (mpm == null) {
            sendSys("error", "projection");
            return;
        }
        Intent consent = Build.VERSION.SDK_INT >= 34
                ? mpm.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay())
                : mpm.createScreenCaptureIntent();
        try {
            startActivityForResult(consent, REQ_PROJECTION);
        } catch (ActivityNotFoundException e) {
            sendSys("error", "projection");
        }
    }

    private void onProjectionResult(int resultCode, Intent data) {
        if (resultCode != RESULT_OK || data == null) {
            sendSys("denied", "projection");
            return;
        }
        Intent svc = new Intent(this, CaptureService.class)
                .setAction(CaptureService.ACTION_START)
                .putExtra(CaptureService.EXTRA_CODE, resultCode)
                .putExtra(CaptureService.EXTRA_DATA, data);
        try {
            startForegroundService(svc);
        } catch (RuntimeException e) {
            sendSys("error", "service");
        }
    }

    private void endSystemAudio() {
        SystemAudio.stop();
        stopService(new Intent(this, CaptureService.class));
    }

    private void sendSys(String state, String detail) {
        if (webView == null) return;
        webView.evaluateJavascript("window.vzSys&&window.vzSys(" + JSONObject.quote(state) + ","
                + JSONObject.quote(detail == null ? "" : detail) + ")", null);
    }

    /* ---------- Saving snapshots and recordings ---------- */

    /** One file being written, chunk by chunk, from the page. */
    private static final class Sink {
        OutputStream out;
        Uri item;      // MediaStore entry on Android 10+
        File file;     // plain file on older Android
        String where;
    }

    private final Map<Integer, Sink> sinks = new HashMap<>();
    private int nextSinkId = 1;

    /** Called from the page; runs on the WebView's bridge thread, not the UI thread. */
    private final class NativeBridge {
        @JavascriptInterface
        public boolean hasSystemAudio() {
            return true;
        }

        @JavascriptInterface
        public String systemAudioMode() {
            return SystemAudio.mode();
        }

        @JavascriptInterface
        public void startSystemAudio() {
            runOnUiThread(MainActivity.this::beginSystemAudio);
        }

        @JavascriptInterface
        public void stopSystemAudio() {
            runOnUiThread(MainActivity.this::endSystemAudio);
        }

        /** "sampleRate;base64 PCM16" of the latest audio, or "" when phone audio is off. */
        @JavascriptInterface
        public String systemAudioFrame() {
            return SystemAudio.frame();
        }

        @JavascriptInterface
        public int beginSave(String name, String mime) {
            boolean image = mime != null && mime.startsWith("image/");
            String safeName = name.replaceAll("[^A-Za-z0-9._-]", "_");
            Sink sink = new Sink();
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    String folder = (image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_MOVIES) + "/VizMaxx";
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, safeName);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri collection = image
                            ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                            : MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    ContentResolver resolver = getContentResolver();
                    sink.item = resolver.insert(collection, v);
                    if (sink.item == null) return 0;
                    sink.out = resolver.openOutputStream(sink.item);
                    sink.where = folder;
                } else {
                    File dir = getExternalFilesDir(image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_MOVIES);
                    if (dir == null) return 0;
                    if (!dir.exists() && !dir.mkdirs()) return 0;
                    sink.file = new File(dir, safeName);
                    sink.out = new FileOutputStream(sink.file);
                    sink.where = dir.getAbsolutePath();
                }
                if (sink.out == null) return 0;
            } catch (IOException | RuntimeException e) {
                discard(sink);
                return 0;
            }
            synchronized (sinks) {
                int id = nextSinkId++;
                sinks.put(id, sink);
                return id;
            }
        }

        @JavascriptInterface
        public boolean writeChunk(int id, String base64) {
            Sink sink;
            synchronized (sinks) { sink = sinks.get(id); }
            if (sink == null) return false;
            try {
                sink.out.write(Base64.decode(base64, Base64.DEFAULT));
                return true;
            } catch (IOException | IllegalArgumentException e) {
                return false;
            }
        }

        /** Returns the folder the file went to, or an empty string if it failed. */
        @JavascriptInterface
        public String finishSave(int id) {
            Sink sink;
            synchronized (sinks) { sink = sinks.remove(id); }
            if (sink == null) return "";
            try {
                sink.out.close();
                if (sink.item != null) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    getContentResolver().update(sink.item, v, null, null);
                } else if (sink.file != null) {
                    MediaScannerConnection.scanFile(MainActivity.this, new String[]{sink.file.getAbsolutePath()}, null, null);
                }
                return sink.where;
            } catch (IOException | RuntimeException e) {
                discard(sink);
                return "";
            }
        }

        @JavascriptInterface
        public void abortSave(int id) {
            Sink sink;
            synchronized (sinks) { sink = sinks.remove(id); }
            if (sink != null) discard(sink);
        }
    }

    private void discard(Sink sink) {
        try {
            if (sink.out != null) sink.out.close();
        } catch (IOException ignored) {
            // already closed
        }
        try {
            if (sink.item != null) getContentResolver().delete(sink.item, null, null);
            if (sink.file != null && sink.file.exists() && !sink.file.delete()) sink.file.deleteOnExit();
        } catch (RuntimeException ignored) {
            // nothing left to clean
        }
    }

    /* ---------- Lifecycle ---------- */

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    /** Back on Android 12 and older; Android 13+ uses the callback registered in onCreate. */
    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    public void onBackPressed() {
        handleBack();
    }

    /** Back closes the page's open panels first, then leaves the app. */
    private void handleBack() {
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript("window.vzBack ? window.vzBack() : false", value -> {
            if (!"true".equals(value)) finish();
        });
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        SystemAudio.listener = null;
        if (isFinishing()) endSystemAudio();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
