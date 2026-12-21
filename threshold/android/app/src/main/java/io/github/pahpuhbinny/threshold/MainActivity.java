package io.github.pahpuhbinny.threshold;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

/**
 * Hosts the Threshold web app in a full-screen WebView.
 *
 * The pages ship inside the APK (assets/www) and are served from
 * https://appassets.androidplatform.net, so the app works offline and
 * saved designs (localStorage) live in the app's private storage.
 *
 * The web app hands finished pictures to {@link NativeBridge}, which
 * writes them to the phone's Pictures or Download folder, or passes
 * them to another app through the share sheet. A file input in the page
 * (used to add a font) opens the phone's file picker.
 */
public class MainActivity extends Activity {

    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + ASSET_HOST + "/assets/www/index.html";
    private static final String FOLDER = "Threshold";
    private static final int PICK_FILE = 7;

    private WebView webView;
    /** The page's file input waiting for the file picker to answer. */
    private ValueCallback<Uri[]> pendingChooser;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.app_background));
        webView = new WebView(this);
        webView.setBackgroundColor(getColor(R.color.app_background));
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);

        setUpEdgeToEdge(root);
        setUpWebView();

        if (savedInstanceState == null || webView.restoreState(savedInstanceState) == null) {
            webView.loadUrl(START_URL);
        }
    }

    /** Draw behind the system bars, then pad the content so nothing hides under them. */
    private void setUpEdgeToEdge(View root) {
        Window window = getWindow();
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                // The app is always dark, so the system bars use light icons.
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(0, mask);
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

    private void setUpWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        // The app has its own pinch zoom on the drawing.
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

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (ASSET_HOST.equals(uri.getHost())) {
                    return false;
                }
                // Any outside link opens in the phone's browser.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) {
                    // No app can open it; stay on the current page.
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                             FileChooserParams params) {
                if (pendingChooser != null) {
                    pendingChooser.onReceiveValue(null);
                }
                pendingChooser = callback;
                // Pictures open the gallery. Font files come with many
                // different types, so for those allow any file and let the
                // page check it.
                boolean picture = false;
                String[] accept = params.getAcceptTypes();
                if (accept != null) {
                    for (String type : accept) {
                        if (type != null && type.trim().startsWith("image/")) picture = true;
                    }
                }
                Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                pick.addCategory(Intent.CATEGORY_OPENABLE);
                pick.setType(picture ? "image/*" : "*/*");
                try {
                    startActivityForResult(Intent.createChooser(pick, picture ? "Choose a picture" : "Choose a font file"), PICK_FILE);
                } catch (ActivityNotFoundException e) {
                    pendingChooser = null;
                    callback.onReceiveValue(null);
                    return false;
                }
                return true;
            }
        });

        webView.addJavascriptInterface(new NativeBridge(), "ThresholdAndroid");
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != PICK_FILE) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        if (pendingChooser == null) {
            return;
        }
        Uri picked = resultCode == RESULT_OK && data != null ? data.getData() : null;
        pendingChooser.onReceiveValue(picked == null ? null : new Uri[] {picked});
        pendingChooser = null;
    }

    /**
     * Receives exported pictures from the web app as base64 text.
     * Both methods return a short message that the web app shows as a toast.
     * They run on the WebView's bridge thread, not the UI thread, so the
     * file writing here does not freeze the screen.
     */
    private final class NativeBridge {

        /** Saves PNGs to Pictures/Threshold and SVGs to Download/Threshold. */
        @JavascriptInterface
        public String saveFile(String base64, String mime, String name) {
            String fileName = safeName(name);
            byte[] bytes;
            try {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                return "Could not read the picture";
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                // Older Android needs a storage permission to write to shared
                // folders; the share sheet works without one.
                return share(bytes, mime, fileName);
            }
            boolean image = mime.startsWith("image/png");
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            String folder = (image ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS)
                    + "/" + FOLDER;
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);

            ContentResolver resolver = getContentResolver();
            Uri collection = image
                    ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                    : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
            Uri item = null;
            try {
                item = resolver.insert(collection, values);
                if (item == null) {
                    return "Could not save " + fileName;
                }
                try (OutputStream out = resolver.openOutputStream(item)) {
                    if (out == null) {
                        throw new IOException("no output stream");
                    }
                    out.write(bytes);
                }
                values.clear();
                values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                resolver.update(item, values, null, null);
                return "Saved to " + folder + "/" + fileName;
            } catch (IOException | RuntimeException e) {
                if (item != null) {
                    resolver.delete(item, null, null);
                }
                return "Could not save " + fileName;
            }
        }

        /** Opens the share sheet so the picture can go to any app. */
        @JavascriptInterface
        public String shareFile(String base64, String mime, String name) {
            try {
                return share(Base64.decode(base64, Base64.DEFAULT), mime, safeName(name));
            } catch (IllegalArgumentException e) {
                return "Could not read the picture";
            }
        }
    }

    private String share(byte[] bytes, String mime, String fileName) {
        File dir = new File(getCacheDir(), "exports");
        if (!dir.isDirectory() && !dir.mkdirs()) {
            return "Could not prepare " + fileName;
        }
        File[] old = dir.listFiles();
        if (old != null) {
            for (File f : old) {
                // Keep the folder small; earlier exports were already shared.
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
        File file = new File(dir, fileName);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(bytes);
        } catch (IOException e) {
            return "Could not prepare " + fileName;
        }
        Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".files", file);
        Intent send = new Intent(Intent.ACTION_SEND);
        send.setType(mime);
        send.putExtra(Intent.EXTRA_STREAM, uri);
        send.putExtra(Intent.EXTRA_TITLE, fileName);
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(send, "Share " + fileName);
        runOnUiThread(() -> {
            try {
                startActivity(chooser);
            } catch (ActivityNotFoundException ignored) {
                // Nothing can receive it.
            }
        });
        return "Choose where to send it";
    }

    /** Keeps only characters that every file system accepts. */
    private static String safeName(String name) {
        String clean = name == null ? "" : name.replaceAll("[^A-Za-z0-9._-]+", "-");
        clean = clean.replaceAll("^[-.]+", "");
        if (clean.isEmpty()) {
            clean = "threshold";
        }
        return clean.length() > 120 ? clean.substring(clean.length() - 120) : clean;
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    /** Back first closes the symbol editor, then leaves full view or zoom, then leaves the app. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript("window.thresholdBack ? window.thresholdBack() : false", result -> {
            if (!"true".equals(result)) {
                finish();
            }
        });
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
