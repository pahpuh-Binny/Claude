package io.github.pahpuhbinny.unpack;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.DocumentsContract;
import android.text.InputType;
import android.text.format.Formatter;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.BaseAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final int PICK_ARCHIVES = 1;
    private static final int PICK_FOLDER = 2;
    private static final int[] SCREENS = {R.id.home, R.id.browse, R.id.progress, R.id.result};

    /** Reads an archive's file list off the main thread. */
    private static final class Listing {
        volatile boolean cancelled;
        volatile float fraction;
        volatile int count;
        String name;
        Node root;
        boolean encrypted;
        IOException error;
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Adapter adapter = new Adapter();
    private int screen = R.id.home;
    private Listing listing;
    private List<Uri> archives = new ArrayList<>();
    private Node folder;
    private boolean encrypted;
    private String password;
    private Uri destination;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setContentView(R.layout.main);
        findViewById(R.id.root).setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
            } else {
                v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        findViewById(R.id.open).setOnClickListener(v -> pickArchives());
        findViewById(R.id.toggle).setOnClickListener(v -> {
            folder.select(folder.selected < folder.files);
            showFolder(folder);
        });
        findViewById(R.id.extract).setOnClickListener(v -> startExtract());
        findViewById(R.id.cancel).setOnClickListener(v -> cancel());
        findViewById(R.id.done).setOnClickListener(v -> goHome());
        ListView list = findViewById(R.id.list);
        list.setAdapter(adapter);
        list.setOnItemClickListener((parent, view, position, id) -> {
            Node n = adapter.getItem(position);
            if (n.folder) showFolder(n);
            else toggle(n);
        });
        if (Job.current != null) watchJob();
        else if (saved == null) openFrom(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openFrom(intent);
    }

    /** Another app asked to open an archive with Unpack. */
    private void openFrom(Intent intent) {
        if (!Intent.ACTION_VIEW.equals(intent.getAction()) || intent.getData() == null) return;
        if (Job.current != null && !Job.current.finished) {
            Toast.makeText(this, R.string.busy, Toast.LENGTH_LONG).show();
            return;
        }
        Job.current = null;
        openArchive(intent.getData());
    }

    private void show(int id) {
        screen = id;
        for (int s : SCREENS) findViewById(s).setVisibility(s == id ? View.VISIBLE : View.GONE);
    }

    private void goHome() {
        Job.current = null;
        folder = null;
        password = null;
        show(R.id.home);
    }

    @Override
    @SuppressWarnings("deprecation") // the replacement needs Android 13
    public void onBackPressed() {
        if (screen == R.id.browse) {
            if (folder.parent != null) showFolder(folder.parent);
            else goHome();
        } else if (screen == R.id.result) {
            goHome();
        } else if (screen == R.id.progress && listing != null) {
            cancel();
        } else {
            super.onBackPressed();
        }
    }

    private void cancel() {
        if (listing != null) {
            listing.cancelled = true;
            listing = null;
            goHome();
        } else if (Job.current != null) {
            Job.current.cancelRequested = true;
        }
    }

    // --- Picking files and folders ---

    private void pickArchives() {
        launch(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*")
                .addCategory(Intent.CATEGORY_OPENABLE)
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), PICK_ARCHIVES);
    }

    private void pickFolder() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        String last = prefs().getString("folder", null);
        if (last != null) intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse(last));
        launch(intent, PICK_FOLDER);
    }

    private SharedPreferences prefs() {
        return getPreferences(MODE_PRIVATE);
    }

    private void launch(Intent intent, int request) {
        try {
            startActivityForResult(intent, request);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, R.string.no_picker, Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (result != RESULT_OK || data == null) return;
        if (request == PICK_ARCHIVES) {
            List<Uri> picked = new ArrayList<>();
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) picked.add(clip.getItemAt(i).getUri());
            } else if (data.getData() != null) {
                picked.add(data.getData());
            }
            if (picked.size() == 1) {
                openArchive(picked.get(0));
            } else if (picked.size() > 1) {
                archives = picked;
                folder = null;
                password = null;
                new AlertDialog.Builder(this)
                        .setMessage(getString(R.string.batch_message, picked.size()))
                        .setPositiveButton(R.string.choose_folder, (d, w) -> pickFolder())
                        .setNegativeButton(R.string.cancel, null)
                        .show();
            }
        } else if (request == PICK_FOLDER && data.getData() != null && !archives.isEmpty()) {
            destination = data.getData();
            prefs().edit().putString("folder", DocumentsContract.buildDocumentUriUsingTree(
                    destination, DocumentsContract.getTreeDocumentId(destination)).toString()).apply();
            startJob();
        }
    }

    // --- Looking inside ---

    private void openArchive(Uri uri) {
        if (listing != null) listing.cancelled = true;
        archives = new ArrayList<>();
        archives.add(uri);
        password = null;
        Listing l = new Listing();
        l.name = Source.nameOf(this, uri);
        listing = l;
        show(R.id.progress);
        this.<TextView>findViewById(R.id.progress_title).setText(getString(R.string.reading, l.name));
        new Thread(() -> {
            list(l, uri);
            main.post(() -> listed(l));
        }, "list").start();
        pollListing(l);
    }

    private void list(Listing l, Uri uri) {
        Node root = Node.root();
        try (Source source = Source.open(this, uri, () -> l.cancelled);
                ArchiveReader reader = source.reader(null)) {
            for (int index = 0; !l.cancelled && reader.next(); index++) {
                List<String> path = SafePath.split(reader.path);
                if (reader.directory) root.addFolder(path);
                else if (reader.regular) root.addFile(path, index, reader.size);
                l.encrypted |= reader.encrypted;
                l.count = index + 1;
                l.fraction = reader.position();
            }
        } catch (IOException e) {
            l.error = e;
        } catch (RuntimeException e) {
            l.error = new IOException("Can’t read this file.", e);
        }
        l.root = root;
    }

    private void pollListing(Listing l) {
        if (listing != l) return;
        this.<ProgressBar>findViewById(R.id.bar).setProgress((int) (l.fraction * 1000));
        this.<TextView>findViewById(R.id.progress_detail).setText(l.count == 0 ? "" : l.count + " items");
        main.postDelayed(() -> pollListing(l), 150);
    }

    private void listed(Listing l) {
        if (listing != l || isDestroyed()) return;
        listing = null;
        // A cut-off archive can still have readable files at the start.
        if (l.error != null && l.root.files == 0) {
            goHome();
            message(getString(R.string.cannot_open), l.error.getMessage());
            return;
        }
        encrypted = l.encrypted;
        this.<TextView>findViewById(R.id.title).setText(l.name);
        show(R.id.browse);
        showFolder(l.root);
        if (l.error != null) message(getString(R.string.app_name), l.error.getMessage());
    }

    private void message(String title, String text) {
        new AlertDialog.Builder(this).setTitle(title).setMessage(text)
                .setPositiveButton(R.string.ok, null).show();
    }

    private void showFolder(Node n) {
        boolean moved = folder != n;
        folder = n;
        this.<TextView>findViewById(R.id.path).setText(n.parent == null ? summary(n) : n.path().substring(1));
        Button toggle = findViewById(R.id.toggle);
        toggle.setText(n.files > 0 && n.selected == n.files ? R.string.select_none : R.string.select_all);
        toggle.setEnabled(n.files > 0);
        int selected = top().selected;
        this.<Button>findViewById(R.id.extract).setText(
                selected == 0 ? getString(R.string.extract_all) : getString(R.string.extract_selected, selected));
        findViewById(R.id.extract).setEnabled(top().files > 0 || !top().children().isEmpty());
        findViewById(R.id.empty).setVisibility(n.children().isEmpty() ? View.VISIBLE : View.GONE);
        adapter.notifyDataSetChanged();
        if (moved) this.<ListView>findViewById(R.id.list).setSelection(0);
    }

    private Node top() {
        Node n = folder;
        while (n.parent != null) n = n.parent;
        return n;
    }

    private void toggle(Node n) {
        n.select(n.selected < n.files);
        showFolder(folder);
    }

    private String summary(Node n) {
        if (!n.folder) return Formatter.formatFileSize(this, n.size);
        return (n.files == 1 ? "1 file" : n.files + " files") + ", " + Formatter.formatFileSize(this, n.size);
    }

    private final class Adapter extends BaseAdapter {
        @Override
        public int getCount() {
            return folder == null ? 0 : folder.children().size();
        }

        @Override
        public Node getItem(int position) {
            return folder.children().get(position);
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public View getView(int position, View row, ViewGroup parent) {
            if (row == null) row = getLayoutInflater().inflate(R.layout.row, parent, false);
            Node n = getItem(position);
            row.<ImageView>findViewById(R.id.icon).setImageResource(n.folder ? R.drawable.ic_folder : R.drawable.ic_file);
            row.<TextView>findViewById(R.id.name).setText(n.name);
            String detail = summary(n);
            if (n.folder && n.selected > 0) detail += ", " + n.selected + " selected";
            row.<TextView>findViewById(R.id.detail).setText(detail);
            CheckBox check = row.findViewById(R.id.check);
            check.setEnabled(n.files > 0);
            check.setChecked(n.files > 0 && n.selected == n.files);
            check.setContentDescription("Select " + n.name);
            check.setOnClickListener(v -> toggle(n));
            return row;
        }
    }

    // --- Extracting ---

    private void startExtract() {
        destination = null;
        if (encrypted && password == null) askPassword(false);
        else pickFolder();
    }

    private void askPassword(boolean wrong) {
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        input.setHint(R.string.password_hint);
        FrameLayout frame = new FrameLayout(this);
        int pad = (int) (20 * getResources().getDisplayMetrics().density);
        frame.setPadding(pad, 0, pad, 0);
        frame.addView(input);
        AlertDialog.Builder b = new AlertDialog.Builder(this)
                .setTitle(R.string.password_title)
                .setView(frame)
                .setPositiveButton(R.string.ok, (d, w) -> {
                    password = input.getText().toString();
                    // After a wrong password, the folder is already chosen.
                    if (destination != null) startJob();
                    else pickFolder();
                })
                .setNegativeButton(R.string.cancel, null);
        if (wrong) b.setMessage(R.string.password_wrong);
        b.show();
        input.requestFocus();
    }

    private void startJob() {
        Set<Integer> wanted = null;
        if (folder != null && top().selected > 0) {
            wanted = new HashSet<>();
            top().collectSelected(wanted);
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
        }
        Job.current = new Job(new ArrayList<>(archives), destination, wanted, password);
        startForegroundService(new Intent(this, ExtractService.class));
        watchJob();
    }

    private void watchJob() {
        show(R.id.progress);
        pollJob(Job.current);
    }

    private void pollJob(Job job) {
        if (Job.current != job || isDestroyed()) return;
        if (job.finished) {
            if (job.passwordNeeded && folder != null) {
                Job.current = null;
                password = null;
                show(R.id.browse);
                askPassword(true);
                return;
            }
            this.<TextView>findViewById(R.id.result_title).setText(job.title);
            this.<TextView>findViewById(R.id.result_detail).setText(job.detail);
            show(R.id.result);
            return;
        }
        this.<TextView>findViewById(R.id.progress_title).setText(getString(R.string.extracting, job.archive));
        this.<TextView>findViewById(R.id.progress_detail).setText(job.file);
        this.<ProgressBar>findViewById(R.id.bar).setProgress((int) (job.fraction * 1000));
        main.postDelayed(() -> pollJob(job), 150);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (listing != null) listing.cancelled = true;
    }
}
