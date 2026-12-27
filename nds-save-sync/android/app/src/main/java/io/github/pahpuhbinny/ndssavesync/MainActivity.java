package io.github.pahpuhbinny.ndssavesync;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/**
 * Buttons and a log around bridge.py. Python runs on one worker thread; when it
 * needs an answer it calls ask(), choose() or readFile() here, which show
 * something on the main thread and block the worker until the player responds.
 */
public class MainActivity extends Activity {
    private static final int PICK_FILE = 1;
    private static final Object NONE = new Object();

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final List<Button> buttons = new ArrayList<>();
    private TextView log;
    private ScrollView logScroll;
    private ScrollView controls;
    private LinearLayout page;
    private LinearLayout row;
    private Button main;
    private PyObject bridge;
    private boolean busy = true;
    private String next = "sync";
    private BlockingQueue<Object> fileAnswer;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        int pad = dp(12);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        controls = new ScrollView(this);
        controls.addView(root);
        page = new LinearLayout(this);
        page.setPadding(pad, pad, pad, pad);
        LinearLayout frame = new LinearLayout(this);
        frame.setFitsSystemWindows(true);
        frame.addView(page, new LinearLayout.LayoutParams(-1, -1));

        TextView title = new TextView(this);
        title.setText(R.string.app_name);
        title.setTextSize(22);
        root.addView(title);

        main = button("Starting\u2026", v -> primary());
        root.addView(main, new LinearLayout.LayoutParams(-1, -2));
        row = new LinearLayout(this);
        row.addView(button("Preview", v -> run("preview")));
        row.addView(button("Add a save location", v -> run("add")));
        row.addView(button("More", v -> more()));
        root.addView(row);

        log = new TextView(this);
        log.setTextIsSelectable(true);
        log.setPadding(pad, pad, pad, pad);
        logScroll = new ScrollView(this);
        logScroll.addView(log);
        page.addView(controls);
        page.addView(logScroll);
        arrange(getResources().getConfiguration());
        setContentView(frame);
        refresh(false, false);

        log("Save inside the game and close the emulator before you sync.\n"
                + "Sync before you play and after you play.\n\n");
        worker.execute(() -> {
            bridge = Python.getInstance().getModule("bridge");
            bridge.callAttr("start", this, getFilesDir().getPath(), Build.MODEL);
            finished();
        });
    }

    /** Buttons above the log, or beside it on wide, short screens such as handhelds. */
    private void arrange(Configuration c) {
        boolean wide = c.orientation == Configuration.ORIENTATION_LANDSCAPE;
        page.setOrientation(wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        controls.setLayoutParams(wide ? new LinearLayout.LayoutParams(0, -1, 1)
                : new LinearLayout.LayoutParams(-1, -2));
        logScroll.setLayoutParams(wide ? new LinearLayout.LayoutParams(0, -1, 1)
                : new LinearLayout.LayoutParams(-1, 0, 1));
        row.setOrientation(wide ? LinearLayout.VERTICAL : LinearLayout.HORIZONTAL);
        for (int i = 0; i < row.getChildCount(); i++) {
            row.getChildAt(i).setLayoutParams(wide ? new LinearLayout.LayoutParams(-1, -2)
                    : new LinearLayout.LayoutParams(0, -2, i == 1 ? 2 : 1));
        }
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        arrange(c);
    }

    @Override
    protected void onDestroy() {
        worker.shutdownNow();
        super.onDestroy();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!busy) {
            worker.execute(this::finished);
        }
    }

    private Button button(String text, View.OnClickListener onClick) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setOnClickListener(onClick);
        buttons.add(b);
        return b;
    }

    private int dp(int n) {
        return Math.round(n * getResources().getDisplayMetrics().density);
    }

    // ------------------------------------------------------------- actions

    /** The big button is always the next step that makes sense. */
    private void refresh(boolean signedIn, boolean hasTargets) {
        String text;
        if (busy) {
            text = "Working\u2026";
        } else if (!hasStorage()) {
            next = "storage";
            text = "1. Allow access to your save files";
        } else if (!signedIn) {
            next = "sign_in";
            text = "2. Sign in to Google Drive";
        } else if (!hasTargets) {
            next = "add";
            text = "3. Add a save location";
        } else {
            next = "sync";
            text = "Sync now";
        }
        main.setText(text);
        for (Button b : buttons) {
            b.setEnabled(!busy);
        }
    }

    private void primary() {
        if (next.equals("storage")) {
            askStorage();
        } else {
            run(next);
        }
    }

    private void more() {
        String[] names = {"Sign in to Google", "Earlier saves", "Match a save with a different name",
                "Remove a save location"};
        String[] actions = {"sign_in", "earlier", "link", "remove"};
        new AlertDialog.Builder(this).setTitle("More")
                .setItems(names, (d, i) -> run(actions[i])).show();
    }

    private void run(String action) {
        if (busy) {
            return;
        }
        busy = true;
        refresh(false, false);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        worker.execute(() -> {
            bridge.callAttr("run", action);
            finished();
        });
    }

    /** On the worker thread, after something may have changed. */
    private void finished() {
        boolean signedIn = bridge.callAttr("signed_in").toBoolean();
        boolean hasTargets = bridge.callAttr("has_targets").toBoolean();
        runOnUiThread(() -> {
            busy = false;
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            refresh(signedIn, hasTargets);
        });
    }

    // ------------------------------------------------------------- storage

    private boolean hasStorage() {
        if (Build.VERSION.SDK_INT >= 30) {
            return Environment.isExternalStorageManager();
        }
        return checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void askStorage() {
        if (Build.VERSION.SDK_INT < 30) {
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 0);
            return;
        }
        try {
            startActivity(new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                    Uri.parse("package:" + getPackageName())));
        } catch (ActivityNotFoundException e) {
            startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
        }
    }

    // -------------------------------------------- called from Python's thread

    public String storage() {
        return Environment.getExternalStorageDirectory().getPath();
    }

    public void log(String text) {
        runOnUiThread(() -> {
            log.append(text);
            logScroll.post(() -> logScroll.fullScroll(View.FOCUS_DOWN));
        });
    }

    private Object await(Consumer<BlockingQueue<Object>> show) {
        BlockingQueue<Object> answer = new ArrayBlockingQueue<>(1);
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) {
                answer.offer(NONE);
            } else {
                show.accept(answer);
            }
        });
        try {
            Object got = answer.take();
            return got == NONE ? null : got;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return null;
        }
    }

    public String ask(String text, String initial, boolean secret) {
        return (String) await(answer -> {
            EditText box = new EditText(this);
            box.setSingleLine();
            box.setInputType(InputType.TYPE_CLASS_TEXT | (secret
                    ? InputType.TYPE_TEXT_VARIATION_PASSWORD : InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS));
            box.setText(initial);
            box.setSelection(box.length());
            LinearLayout wrap = new LinearLayout(this);
            wrap.setPadding(dp(20), 0, dp(20), 0);
            wrap.addView(box, new LinearLayout.LayoutParams(-1, -2));
            new AlertDialog.Builder(this).setTitle(null).setMessage(text).setView(wrap)
                    .setPositiveButton("OK", (d, w) -> answer.offer(box.getText().toString()))
                    .setNegativeButton("Cancel", null)
                    .setOnDismissListener(d -> answer.offer(NONE)).show();
        });
    }

    /** Returns the index picked, or -1. */
    public int choose(String text, String[] options) {
        Object got = await(answer -> {
            TextView heading = new TextView(this);
            heading.setText(text);
            heading.setTextSize(17);
            heading.setPadding(dp(24), dp(18), dp(24), dp(6));
            new AlertDialog.Builder(this).setCustomTitle(heading)
                    .setItems(options, (d, i) -> answer.offer(i))
                    .setNegativeButton("Cancel", null)
                    .setOnDismissListener(d -> answer.offer(NONE)).show();
        });
        return got == null ? -1 : (Integer) got;
    }

    public void showCode(String url, String code) {
        log("Your code is " + code + "  (enter it at " + url + ")\n");
        runOnUiThread(() -> new AlertDialog.Builder(this).setTitle(code)
                .setMessage("Enter this code at " + url + "\nThen come back here.")
                .setPositiveButton("Copy code and open", (d, w) -> {
                    getSystemService(ClipboardManager.class)
                            .setPrimaryClip(ClipData.newPlainText("code", code));
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (ActivityNotFoundException e) {
                        log("No browser here: open the address on another device.\n");
                    }
                }).show());
    }

    /** Lets the player pick a small text file; returns its contents or null. */
    public String readFile() {
        return (String) await(answer -> {
            fileAnswer = answer;
            Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try {
                startActivityForResult(pick, PICK_FILE);
            } catch (ActivityNotFoundException e) {
                log("! This device has no file picker; type the ID and secret instead.\n");
                answer.offer(NONE);
            }
        });
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request != PICK_FILE || fileAnswer == null) {
            return;
        }
        Object text = NONE;
        if (result == RESULT_OK && data != null && data.getData() != null) {
            try (InputStream in = getContentResolver().openInputStream(data.getData())) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                for (int got; out.size() < 100_000 && (got = in.read(buf)) > 0; ) {
                    out.write(buf, 0, got);
                }
                text = new String(out.toByteArray(), StandardCharsets.UTF_8);
            } catch (IOException | SecurityException e) {
                log("! Could not read that file.\n");
            }
        }
        fileAnswer.offer(text);
        fileAnswer = null;
    }
}
