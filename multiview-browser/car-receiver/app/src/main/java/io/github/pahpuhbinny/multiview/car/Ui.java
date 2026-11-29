package io.github.pahpuhbinny.multiview.car;

import android.content.Context;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.TextView;

/** Colours and small helpers, so the screens stay short. Everything here exists on Android 4.2. */
final class Ui {
    static final int BG = 0xFF0D0F14;
    static final int SURFACE = 0xFF161922;
    static final int SURFACE2 = 0xFF1F2330;
    static final int SURFACE3 = 0xFF2A2F3E;
    static final int TEXT = 0xFFE8EAF0;
    static final int DIM = 0xFF9AA1B2;
    static final int ACCENT = 0xFF5B8CFF;
    static final int SAFE = 0xFF2BD9A8;
    static final int DANGER = 0xFFFF5C6C;
    static final int WARN = 0xFFFFB547;

    private Ui() {
    }

    static int dp(Context c, float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics()) + 0;
    }

    static GradientDrawable round(int color, int radiusPx) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(radiusPx);
        return d;
    }

    static StateListDrawable pressable(int normal, int pressed, int radiusPx) {
        StateListDrawable s = new StateListDrawable();
        s.addState(new int[]{android.R.attr.state_pressed}, round(pressed, radiusPx));
        s.addState(new int[]{}, round(normal, radiusPx));
        return s;
    }

    @SuppressWarnings("deprecation")
    static void setBackground(View v, android.graphics.drawable.Drawable d) {
        // setBackground() needs Android 4.1; this works on every version.
        v.setBackgroundDrawable(d);
    }

    static TextView text(Context c, String s, float sp, int color) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        return t;
    }

    /** A big, easy-to-hit button (a head unit's touch screen is far from your hand). */
    static TextView button(Context c, String label, int fill, int pressed, int textColor, float sp) {
        TextView t = text(c, label, sp, textColor);
        t.setGravity(Gravity.CENTER);
        t.setClickable(true);
        t.setPadding(dp(c, 14), dp(c, 6), dp(c, 14), dp(c, 6));
        setBackground(t, pressable(fill, pressed, dp(c, 10)));
        return t;
    }

    static String time(long ms) {
        if (ms < 0) ms = 0;
        long s = ms / 1000;
        long h = s / 3600;
        long m = (s % 3600) / 60;
        long sec = s % 60;
        return h > 0 ? String.format(java.util.Locale.US, "%d:%02d:%02d", h, m, sec) : String.format(java.util.Locale.US, "%d:%02d", m, sec);
    }
}
