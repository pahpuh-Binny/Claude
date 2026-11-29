package io.github.pahpuhbinny.multiview.car;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.LruCache;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import io.github.pahpuhbinny.carlink.CarClient;

/** The videos the phone is sharing, with pictures. Tap one to play it. */
final class LibraryScreen extends FrameLayout {

    interface Listener {
        void onPlay(CarClient.Item item);

        void onDisconnect();
    }

    private final TextView title;
    private final TextView subtitle;
    private final TextView empty;
    private final ListView list;
    private final Adapter adapter = new Adapter();
    private final List<CarClient.Item> items = new ArrayList<CarClient.Item>();
    private String playingId = "";
    private String banner = "";
    private CarClient client;
    private Listener listener;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService pictures = Executors.newFixedThreadPool(2);
    private final LruCache<String, Bitmap> cache = new LruCache<String, Bitmap>(6 * 1024 * 1024) {
        @Override
        protected int sizeOf(String key, Bitmap value) {
            return value.getRowBytes() * value.getHeight();
        }
    };

    LibraryScreen(Context c) {
        super(c);
        Ui.setBackground(this, new android.graphics.drawable.ColorDrawable(Ui.BG));
        LinearLayout col = new LinearLayout(c);
        col.setOrientation(LinearLayout.VERTICAL);
        addView(col, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));

        LinearLayout bar = new LinearLayout(c);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(Ui.dp(c, 20), Ui.dp(c, 8), Ui.dp(c, 12), Ui.dp(c, 8));
        Ui.setBackground(bar, new android.graphics.drawable.ColorDrawable(Ui.SURFACE));
        LinearLayout names = new LinearLayout(c);
        names.setOrientation(LinearLayout.VERTICAL);
        title = Ui.text(c, "Phone", 20, Ui.TEXT);
        subtitle = Ui.text(c, "", 13, Ui.DIM);
        names.addView(title);
        names.addView(subtitle);
        bar.addView(names, new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));
        TextView disconnect = Ui.button(c, "Disconnect", Ui.SURFACE2, Ui.SURFACE3, Ui.TEXT, 15);
        disconnect.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (listener != null) listener.onDisconnect();
            }
        });
        bar.addView(disconnect, new LinearLayout.LayoutParams(Ui.dp(c, 140), Ui.dp(c, 48)));
        col.addView(bar, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, Ui.dp(c, 64)));

        FrameLayout body = new FrameLayout(c);
        col.addView(body, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, 0, 1f));
        list = new ListView(c);
        list.setDivider(null);
        list.setSelector(new android.graphics.drawable.ColorDrawable(0));
        list.setCacheColorHint(0);
        list.setAdapter(adapter);
        body.addView(list, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        empty = Ui.text(c, "Nothing shared yet.\nOn the phone, add videos to the car playlist.", 16, Ui.DIM);
        empty.setGravity(Gravity.CENTER);
        body.addView(empty, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
    }

    void setListener(Listener l) {
        listener = l;
    }

    void setClient(CarClient c, String phoneName) {
        client = c;
        title.setText(phoneName == null || phoneName.length() == 0 ? "Phone" : phoneName);
    }

    /** A line shown under the name, such as "Connection lost, retrying…". */
    void setBanner(String b) {
        banner = b == null ? "" : b;
        refreshSubtitle();
    }

    void setItems(List<CarClient.Item> newItems, String playing) {
        items.clear();
        items.addAll(newItems);
        playingId = playing == null ? "" : playing;
        empty.setVisibility(items.isEmpty() ? VISIBLE : GONE);
        refreshSubtitle();
        adapter.notifyDataSetChanged();
    }

    private void refreshSubtitle() {
        if (banner.length() > 0) {
            subtitle.setText(banner);
            subtitle.setTextColor(Ui.WARN);
        } else {
            subtitle.setText("Connected · " + items.size() + (items.size() == 1 ? " video" : " videos"));
            subtitle.setTextColor(Ui.SAFE);
        }
    }

    void release() {
        pictures.shutdownNow();
        cache.evictAll();
    }

    private void loadPicture(final CarClient.Item item, final ImageView view) {
        Bitmap cached = cache.get(item.id);
        if (cached != null) {
            view.setImageBitmap(cached);
            return;
        }
        view.setImageBitmap(null);
        if (!item.thumb || client == null) return;
        final CarClient c = client;
        pictures.execute(new Runnable() {
            @Override
            public void run() {
                try {
                    byte[] bytes = c.thumb(item.id);
                    BitmapFactory.Options o = new BitmapFactory.Options();
                    o.inSampleSize = 2;
                    final Bitmap b = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, o);
                    if (b == null) return;
                    cache.put(item.id, b);
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (item.id.equals(view.getTag())) view.setImageBitmap(b);
                        }
                    });
                } catch (Exception ignored) {
                    // no picture: the grey box stays
                }
            }
        });
    }

    private final class Adapter extends BaseAdapter {
        @Override
        public int getCount() {
            return items.size();
        }

        @Override
        public Object getItem(int position) {
            return items.get(position);
        }

        @Override
        public long getItemId(int position) {
            return position;
        }

        @Override
        public View getView(int position, View convertView, ViewGroup parent) {
            Context c = parent.getContext();
            Row row = convertView instanceof Row ? (Row) convertView : new Row(c);
            final CarClient.Item item = items.get(position);
            row.bind(item);
            row.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    if (listener != null) listener.onPlay(item);
                }
            });
            return row;
        }
    }

    private final class Row extends LinearLayout {
        private final ImageView picture;
        private final TextView name;
        private final TextView details;
        private final TextView play;

        Row(Context c) {
            super(c);
            setOrientation(HORIZONTAL);
            setGravity(Gravity.CENTER_VERTICAL);
            setClickable(true);
            setPadding(Ui.dp(c, 14), Ui.dp(c, 8), Ui.dp(c, 14), Ui.dp(c, 8));
            picture = new ImageView(c);
            picture.setScaleType(ImageView.ScaleType.CENTER_CROP);
            Ui.setBackground(picture, new android.graphics.drawable.ColorDrawable(Ui.SURFACE2));
            addView(picture, new LayoutParams(Ui.dp(c, 142), Ui.dp(c, 80)));
            LinearLayout texts = new LinearLayout(c);
            texts.setOrientation(VERTICAL);
            texts.setPadding(Ui.dp(c, 14), 0, Ui.dp(c, 8), 0);
            name = Ui.text(c, "", 18, Ui.TEXT);
            name.setMaxLines(2);
            name.setEllipsize(TextUtils.TruncateAt.END);
            details = Ui.text(c, "", 13, Ui.DIM);
            texts.addView(name);
            texts.addView(details);
            addView(texts, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));
            play = Ui.text(c, "", 14, Ui.SAFE);
            addView(play);
            setLayoutParams(new ListView.LayoutParams(LayoutParams.MATCH_PARENT, Ui.dp(c, 96)));
        }

        void bind(CarClient.Item item) {
            name.setText(item.title);
            StringBuilder d = new StringBuilder();
            if (item.durationMs > 0) d.append(Ui.time(item.durationMs));
            if (item.width > 0) d.append(d.length() > 0 ? "  ·  " : "").append(item.width).append("×").append(item.height);
            if (item.size > 0) d.append(d.length() > 0 ? "  ·  " : "").append(item.size / (1024 * 1024)).append(" MB");
            details.setText(d.toString());
            boolean now = item.id.equals(playingId);
            play.setText(now ? "Playing" : "");
            Ui.setBackground(this, new android.graphics.drawable.ColorDrawable(now ? Ui.SURFACE2 : Ui.BG));
            picture.setTag(item.id);
            loadPicture(item, picture);
        }
    }
}
