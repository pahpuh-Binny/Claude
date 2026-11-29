package io.github.pahpuhbinny.multiview.car;

import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Where you type the phone's address and the PIN it shows. There's an on-screen keypad because a
 * head unit usually has no keyboard.
 */
final class ConnectScreen extends FrameLayout {

    interface Listener {
        void onConnect(String address, String pin);
    }

    private final StringBuilder address = new StringBuilder();
    private final StringBuilder pin = new StringBuilder();
    private boolean editingAddress = false;
    private final TextView addressField;
    private final TextView pinField;
    private final TextView status;
    private final TextView connect;
    private Listener listener;
    private boolean busy;

    ConnectScreen(Context c) {
        super(c);
        Ui.setBackground(this, new android.graphics.drawable.ColorDrawable(Ui.BG));
        LinearLayout row = new LinearLayout(c);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(Ui.dp(c, 24), Ui.dp(c, 16), Ui.dp(c, 24), Ui.dp(c, 16));
        addView(row, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));

        // Left: what to do, and the two boxes.
        LinearLayout left = new LinearLayout(c);
        left.setOrientation(LinearLayout.VERTICAL);
        row.addView(left, new LinearLayout.LayoutParams(0, LayoutParams.MATCH_PARENT, 1f));
        left.addView(Ui.text(c, "Multiview Car", 26, Ui.TEXT));
        TextView how = Ui.text(c,
                "1. On the phone: Multiview > Menu > Send to car > Start sharing.\n" +
                        "2. Join the car to the phone's hotspot (or the same Wi-Fi).\n" +
                        "3. Type the PIN the phone shows.", 14, Ui.DIM);
        how.setPadding(0, Ui.dp(c, 4), 0, Ui.dp(c, 10));
        left.addView(how);

        left.addView(Ui.text(c, "Phone address", 12, Ui.DIM));
        addressField = field(c);
        left.addView(addressField, fieldParams(c));
        left.addView(Ui.text(c, "PIN", 12, Ui.DIM));
        pinField = field(c);
        left.addView(pinField, fieldParams(c));

        status = Ui.text(c, "", 14, Ui.WARN);
        status.setPadding(0, Ui.dp(c, 8), 0, Ui.dp(c, 4));
        left.addView(status);
        connect = Ui.button(c, "Connect", Ui.ACCENT, 0xFF3F6FE0, 0xFFFFFFFF, 20);
        left.addView(connect, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, Ui.dp(c, 56)));

        // Right: the keypad.
        LinearLayout pad = new LinearLayout(c);
        pad.setOrientation(LinearLayout.VERTICAL);
        pad.setGravity(Gravity.CENTER);
        row.addView(pad, new LinearLayout.LayoutParams(Ui.dp(c, 270), LayoutParams.MATCH_PARENT));
        String[][] keys = {{"1", "2", "3"}, {"4", "5", "6"}, {"7", "8", "9"}, {".", "0", "DEL"}};
        for (String[] r : keys) {
            LinearLayout line = new LinearLayout(c);
            line.setOrientation(LinearLayout.HORIZONTAL);
            for (final String k : r) {
                TextView key = Ui.button(c, k, Ui.SURFACE2, Ui.SURFACE3, Ui.TEXT, k.length() > 1 ? 16 : 24);
                key.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        press(k);
                    }
                });
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, Ui.dp(c, 62), 1f);
                lp.setMargins(Ui.dp(c, 4), Ui.dp(c, 4), Ui.dp(c, 4), Ui.dp(c, 4));
                line.addView(key, lp);
            }
            pad.addView(line, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT));
        }

        addressField.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                editingAddress = true;
                refresh();
            }
        });
        pinField.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                editingAddress = false;
                refresh();
            }
        });
        connect.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (busy || listener == null) return;
                listener.onConnect(address.toString().trim(), pin.toString());
            }
        });
        refresh();
    }

    private static TextView field(Context c) {
        TextView t = Ui.text(c, "", 26, Ui.TEXT);
        t.setTypeface(android.graphics.Typeface.MONOSPACE);
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setClickable(true);
        t.setPadding(Ui.dp(c, 14), 0, Ui.dp(c, 14), 0);
        return t;
    }

    private static LinearLayout.LayoutParams fieldParams(Context c) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, Ui.dp(c, 52));
        lp.bottomMargin = Ui.dp(c, 8);
        return lp;
    }

    void setListener(Listener l) {
        listener = l;
    }

    void setAddress(String a) {
        address.setLength(0);
        address.append(a == null ? "" : a);
        editingAddress = address.length() == 0;
        refresh();
    }

    void setMessage(String message, boolean error) {
        status.setText(message == null ? "" : message);
        status.setTextColor(error ? Ui.WARN : Ui.DIM);
    }

    void setBusy(boolean b, String message) {
        busy = b;
        connect.setText(b ? "Connecting…" : "Connect");
        connect.setAlpha(b ? 0.6f : 1f);
        if (message != null) setMessage(message, false);
    }

    void clearPin() {
        pin.setLength(0);
        refresh();
    }

    private void press(String k) {
        StringBuilder target = editingAddress ? address : pin;
        if (k.equals("DEL")) {
            if (target.length() > 0) target.setLength(target.length() - 1);
        } else if (k.equals(".")) {
            if (editingAddress && target.length() < 40) target.append('.');
        } else if (target.length() < (editingAddress ? 40 : 6)) {
            target.append(k);
        }
        // Moving on to the PIN once the address looks complete and the PIN is empty is more than we can guess, so the person taps the box.
        refresh();
    }

    private void refresh() {
        Context c = getContext();
        addressField.setText(address.length() == 0 ? "e.g. 192.168.43.1" : address.toString());
        addressField.setTextColor(address.length() == 0 ? 0xFF5E6578 : Ui.TEXT);
        StringBuilder spaced = new StringBuilder();
        for (int i = 0; i < pin.length(); i++) {
            if (i == 3) spaced.append(' ');
            spaced.append(pin.charAt(i));
        }
        pinField.setText(pin.length() == 0 ? "6 digits" : spaced.toString());
        pinField.setTextColor(pin.length() == 0 ? 0xFF5E6578 : Ui.TEXT);
        Ui.setBackground(addressField, border(c, editingAddress));
        Ui.setBackground(pinField, border(c, !editingAddress));
    }

    private static android.graphics.drawable.GradientDrawable border(Context c, boolean active) {
        android.graphics.drawable.GradientDrawable d = Ui.round(Ui.SURFACE, Ui.dp(c, 10));
        d.setStroke(Ui.dp(c, active ? 2 : 1), active ? Ui.ACCENT : Ui.SURFACE3);
        return d;
    }
}
