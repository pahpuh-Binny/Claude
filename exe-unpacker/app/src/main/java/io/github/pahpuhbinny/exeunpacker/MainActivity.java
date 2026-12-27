package io.github.pahpuhbinny.exeunpacker;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final int PICK = 1, STORAGE = 2;
    private static final int MAX_ROWS = 100;

    private LinearLayout content;
    private File shownFolder;          // a folder's page, or null for the start page
    private Unpacker.Result shownResult;
    private Job handled;               // finished run whose outcome was already shown
    private List<Job.Source> waiting;  // picked before storage access was granted

    // Widgets of the running job, updated in place.
    private TextView progressText;
    private ProgressBar progressBar;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setContentView(R.layout.activity_main);
        content = findViewById(R.id.content);
        if (state != null && state.getString("folder") != null) shownFolder = new File(state.getString("folder"));
        if (state == null) handleIntent(getIntent());
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (shownFolder != null) out.putString("folder", shownFolder.getPath());
    }

    @Override protected void onStart() {
        super.onStart();
        Job.onChange = this::jobChanged;
        show();
        jobChanged();
    }

    @Override protected void onStop() {
        Job.onChange = null;
        super.onStop();
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (shownFolder != null && !Job.busy()) openPage(null, null);
        else super.onBackPressed();
    }

    // ---- Getting a file ----

    @SuppressWarnings("deprecation")
    private void handleIntent(Intent i) {
        Uri uri = null;
        if (Intent.ACTION_VIEW.equals(i.getAction())) uri = i.getData();
        else if (Intent.ACTION_SEND.equals(i.getAction())) uri = i.getParcelableExtra(Intent.EXTRA_STREAM);
        if (uri != null) begin(new ArrayList<>(List.of(uri)));
    }

    private void pick() {
        // Windows files have no dependable type on Android, so show everything.
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try {
            startActivityForResult(i, PICK);
        } catch (ActivityNotFoundException e) {
            toast(R.string.no_app);
        }
    }

    @Override protected void onActivityResult(int request, int code, Intent data) {
        if (request != PICK || code != RESULT_OK || data == null) return;
        List<Uri> uris = new ArrayList<>();
        ClipData clip = data.getClipData();
        if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) uris.add(clip.getItemAt(i).getUri());
        else if (data.getData() != null) uris.add(data.getData());
        if (!uris.isEmpty()) begin(uris);
    }

    private void begin(List<Uri> uris) {
        if (Job.busy()) { toast(R.string.busy); return; }
        List<Job.Source> sources = new ArrayList<>();
        for (Uri u : uris) sources.add(describe(u));
        // The installer goes first; the rest are companions such as setup-1.bin.
        sources.sort((a, b) -> rank(a.name) - rank(b.name));
        if (Build.VERSION.SDK_INT <= 29
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            waiting = sources;
            requestPermissions(new String[] {Manifest.permission.WRITE_EXTERNAL_STORAGE}, STORAGE);
            return;
        }
        Job.start(this, sources, null, nested(), null);
    }

    @Override public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        if (request != STORAGE || waiting == null) return;
        List<Job.Source> sources = waiting;
        waiting = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED)
            Job.start(this, sources, null, nested(), null);
        else toast(R.string.need_storage);
    }

    private static int rank(String name) {
        String n = name.toLowerCase(Locale.ROOT);
        return n.endsWith(".exe") ? 0 : n.endsWith(".msi") ? 1 : 2;
    }

    private Job.Source describe(Uri uri) {
        String name = null;
        long size = -1;
        try (Cursor c = getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int n = c.getColumnIndex(OpenableColumns.DISPLAY_NAME), s = c.getColumnIndex(OpenableColumns.SIZE);
                if (n >= 0) name = c.getString(n);
                if (s >= 0 && !c.isNull(s)) size = c.getLong(s);
            }
        } catch (RuntimeException ignored) { // Some apps' providers do not answer.
        }
        if (name == null) name = uri.getLastPathSegment();
        return new Job.Source(uri, name == null ? "installer.exe" : name, size);
    }

    private boolean nested() { return getPreferences(MODE_PRIVATE).getBoolean("nested", true); }

    // ---- Following the job ----

    private void jobChanged() {
        Job job = Job.current;
        boolean busy = Job.busy();
        if (busy) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (job == null) return;
        if (busy) {
            if (progressText == null) show();
            if (job.cancelled) {
                // Removing a large unfinished folder can take a moment.
                progressText.setText(R.string.cancelling);
                progressBar.setIndeterminate(true);
                return;
            }
            progressText.setText(getString(job.state == Job.State.COPYING ? R.string.copying : R.string.unpacking, job.step));
            progressBar.setIndeterminate(job.percent < 0);
            if (job.percent >= 0) progressBar.setProgress(job.percent);
            return;
        }
        if (handled == job) return;
        handled = job;
        switch (job.state) {
            case DONE: openPage(job.dest, job.result); break;
            case CANCELLED: show(); toast(R.string.cancelled); break;
            case NEEDS_PASSWORD: show(); askPassword(job); break;
            default:
                show();
                new AlertDialog.Builder(this).setTitle(R.string.failed).setMessage(job.error)
                        .setPositiveButton(R.string.ok, null).show();
        }
    }

    private void askPassword(Job job) {
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        FrameLayout box = new FrameLayout(this);
        box.setPadding(dp(20), 0, dp(20), 0);
        box.addView(input);
        new AlertDialog.Builder(this).setTitle(R.string.password_title)
                .setMessage(getString(R.string.password_message, job.step)).setView(box)
                .setPositiveButton(R.string.unpack, (d, w) -> job.retry(input.getText().toString()))
                .setNegativeButton(R.string.cancel, null).show();
    }

    // ---- Pages ----

    private void openPage(File folder, Unpacker.Result result) {
        shownFolder = folder;
        shownResult = result;
        show();
        findViewById(android.R.id.content).post(() -> ((View) content.getParent()).scrollTo(0, 0));
    }

    private void show() {
        content.removeAllViews();
        progressText = null;
        progressBar = null;
        if (Job.busy()) showProgress();
        else if (shownFolder != null && shownFolder.isDirectory()) showFolder();
        else { shownFolder = null; showStart(); }
    }

    private void showStart() {
        text(getString(R.string.app_name), 28, R.color.text, true, 8);
        text(getString(R.string.intro), 16, R.color.text_soft, false, 8);
        button(R.string.choose, this::pick);

        LinearLayout card = card();
        Switch s = new Switch(this);
        s.setText(R.string.nested);
        s.setTextSize(16);
        s.setTextColor(getColor(R.color.text));
        s.setMinHeight(dp(48));
        s.setChecked(nested());
        s.setOnCheckedChangeListener((v, on) -> getPreferences(MODE_PRIVATE).edit().putBoolean("nested", on).apply());
        card.addView(s);
        card.addView(label(getString(R.string.nested_detail), 14, R.color.text_soft, false));

        File[] folders = Job.outputRoot().listFiles(File::isDirectory);
        if (folders == null || folders.length == 0) return;
        Arrays.sort(folders, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
        text(getString(R.string.recent), 18, R.color.text, true, 28);
        for (int i = 0; i < Math.min(MAX_ROWS, folders.length); i++) {
            File f = folders[i];
            row(f.getName(), null, () -> openPage(f, null));
        }
    }

    private void showProgress() {
        text(getString(R.string.app_name), 28, R.color.text, true, 8);
        LinearLayout card = card();
        progressText = label("", 16, R.color.text, true);
        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        card.addView(progressText);
        card.addView(progressBar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(32)));
        card.addView(label(getString(R.string.keep_open), 14, R.color.text_soft, false));
        button(R.string.cancel, () -> Job.current.cancel());
    }

    private void showFolder() {
        List<File> installs = new ArrayList<>(), programs = new ArrayList<>();
        long[] totals = new long[2];
        scan(shownFolder, installs, programs, totals);

        TextView back = text("‹ " + getString(R.string.back), 16, R.color.accent, true, 0);
        back.setMinHeight(dp(48));
        back.setGravity(Gravity.CENTER_VERTICAL);
        back.setOnClickListener(v -> openPage(null, null));
        text(shownFolder.getName(), 24, R.color.text, true, 0);
        text(getString(R.string.summary,
                getResources().getQuantityString(R.plurals.files, (int) totals[0], (int) totals[0]),
                android.text.format.Formatter.formatFileSize(this, totals[1]),
                Job.outputRoot().toPath().relativize(shownFolder.toPath())), 14, R.color.text_soft, false, 4);
        if (shownResult != null) {
            if (shownResult.kind == Unpacker.Kind.PROGRAM)
                text(getString(R.string.plain_program), 15, R.color.warning, false, 12);
            for (String w : shownResult.warnings) text(w, 15, R.color.warning, false, 12);
        }
        button(R.string.open_folder, this::openFolder);

        text(getString(R.string.install_files), 18, R.color.text, true, 28);
        if (installs.isEmpty()) text(getString(R.string.no_install_files), 15, R.color.text_soft, false, 4);
        rows(installs);
        if (!programs.isEmpty()) {
            text(getString(R.string.programs), 18, R.color.text, true, 28);
            rows(programs);
        }
    }

    private void rows(List<File> files) {
        for (int i = 0; i < Math.min(MAX_ROWS, files.size()); i++) {
            File f = files.get(i);
            String where = shownFolder.toPath().relativize(f.getParentFile().toPath()).toString();
            row(f.getName(), where, () -> act(f));
        }
    }

    private static void scan(File dir, List<File> installs, List<File> programs, long[] totals) {
        File[] files = dir.listFiles();
        if (files == null) return;
        Arrays.sort(files);
        for (File f : files) {
            if (f.isDirectory()) { scan(f, installs, programs, totals); continue; }
            totals[0]++;
            totals[1] += f.length();
            if (Unpacker.isInstaller(f.getName()) || isApk(f)) installs.add(f);
            else if (f.getName().toLowerCase(Locale.ROOT).endsWith(".exe")) programs.add(f);
        }
    }

    private static boolean isApk(File f) { return f.getName().toLowerCase(Locale.ROOT).endsWith(".apk"); }

    // ---- Acting on a file ----

    private void act(File f) {
        AlertDialog.Builder b = new AlertDialog.Builder(this).setTitle(f.getName());
        if (isApk(f)) {
            b.setPositiveButton(R.string.install, (d, w) -> open(f, "application/vnd.android.package-archive", false));
        } else {
            b.setMessage(R.string.open_with_note);
            b.setPositiveButton(R.string.unpack, (d, w) -> {
                if (Job.busy()) toast(R.string.busy);
                else Job.start(this, null, f, nested(), null);
            });
            b.setNeutralButton(R.string.open_with, (d, w) -> open(f, "application/x-msdownload", true));
        }
        b.setNegativeButton(R.string.cancel, null).show();
    }

    private void open(File f, String type, boolean choose) {
        Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, type)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        if (choose) {
            i = Intent.createChooser(i, getString(R.string.open_with));
            i.putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, new android.content.ComponentName[] {getComponentName()});
        }
        launch(i);
    }

    private void openFolder() {
        String id = "primary:Download/" + Job.outputRoot().getName() + "/"
                + Job.outputRoot().toPath().relativize(shownFolder.toPath());
        Uri uri = DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", id);
        launch(new Intent(Intent.ACTION_VIEW).setDataAndType(uri, DocumentsContract.Document.MIME_TYPE_DIR));
    }

    private void launch(Intent i) {
        try {
            startActivity(i);
        } catch (ActivityNotFoundException | SecurityException e) {
            toast(R.string.no_app);
        }
    }

    // ---- Small view helpers ----

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    private void toast(int text) { Toast.makeText(this, text, Toast.LENGTH_LONG).show(); }

    private TextView label(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(getColor(color));
        if (bold) t.setTypeface(android.graphics.Typeface.create("sans-serif-medium", 0));
        return t;
    }

    private void add(View v, int top) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        content.addView(v, p);
    }

    private TextView text(String s, int sp, int color, boolean bold, int top) {
        TextView t = label(s, sp, color, bold);
        add(t, top);
        return t;
    }

    private void button(int text, Runnable action) {
        TextView t = label(getString(text), 17, R.color.on_accent, true);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(dp(56));
        t.setBackgroundResource(R.drawable.button);
        t.setOnClickListener(v -> action.run());
        add(t, 20);
    }

    private LinearLayout card() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(16), dp(12), dp(16), dp(12));
        l.setBackgroundResource(R.drawable.card);
        add(l, 16);
        return l;
    }

    private void row(String title, String detail, Runnable action) {
        LinearLayout l = card();
        ((LinearLayout.LayoutParams) l.getLayoutParams()).topMargin = dp(8);
        l.setMinimumHeight(dp(56));
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setOnClickListener(v -> action.run());
        l.addView(label(title, 16, R.color.text, true));
        if (detail != null && !detail.isEmpty()) l.addView(label(detail, 13, R.color.text_soft, false));
    }
}
