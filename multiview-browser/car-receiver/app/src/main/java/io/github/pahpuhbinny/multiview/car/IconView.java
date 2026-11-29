package io.github.pahpuhbinny.multiview.car;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.view.View;

/**
 * A button icon drawn with shapes. Old Android fonts don't have play and pause symbols, and
 * this avoids needing picture files for each size.
 */
final class IconView extends View {

    static final int PLAY = 0;
    static final int PAUSE = 1;
    static final int NEXT = 2;
    static final int PREV = 3;
    static final int BACK = 4;
    static final int REWIND = 5;
    static final int FORWARD = 6;
    static final int CLOSE = 7;

    private int type;
    private int color = Ui.TEXT;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final RectF rect = new RectF();
    private boolean round = true;

    IconView(Context c, int type) {
        super(c);
        this.type = type;
        setClickable(true);
    }

    void setType(int t) {
        if (t != type) {
            type = t;
            invalidate();
        }
    }

    void setColor(int c) {
        color = c;
        invalidate();
    }

    void setRound(boolean r) {
        round = r;
        invalidate();
    }

    private void triangle(float x, float y, float w, float h, boolean right) {
        path.reset();
        if (right) {
            path.moveTo(x, y);
            path.lineTo(x + w, y + h / 2);
            path.lineTo(x, y + h);
        } else {
            path.moveTo(x + w, y);
            path.lineTo(x, y + h / 2);
            path.lineTo(x + w, y + h);
        }
        path.close();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        float w = getWidth();
        float h = getHeight();
        if (round) {
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(isPressed() ? 0x66FFFFFF : 0x33000000);
            canvas.drawCircle(w / 2, h / 2, Math.min(w, h) / 2, paint);
        } else if (isPressed()) {
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(0x33FFFFFF);
            canvas.drawCircle(w / 2, h / 2, Math.min(w, h) / 2, paint);
        }
        float s = Math.min(w, h) * (round ? 0.42f : 0.5f);
        float cx = w / 2;
        float cy = h / 2;
        paint.setColor(color);
        paint.setStyle(Paint.Style.FILL);
        switch (type) {
            case PLAY:
                triangle(cx - s * 0.38f, cy - s / 2, s * 0.9f, s, true);
                canvas.drawPath(path, paint);
                break;
            case PAUSE:
                rect.set(cx - s * 0.5f, cy - s / 2, cx - s * 0.12f, cy + s / 2);
                canvas.drawRect(rect, paint);
                rect.set(cx + s * 0.12f, cy - s / 2, cx + s * 0.5f, cy + s / 2);
                canvas.drawRect(rect, paint);
                break;
            case NEXT:
                triangle(cx - s * 0.5f, cy - s / 2, s * 0.85f, s, true);
                canvas.drawPath(path, paint);
                rect.set(cx + s * 0.4f, cy - s / 2, cx + s * 0.58f, cy + s / 2);
                canvas.drawRect(rect, paint);
                break;
            case PREV:
                triangle(cx - s * 0.35f, cy - s / 2, s * 0.85f, s, false);
                canvas.drawPath(path, paint);
                rect.set(cx - s * 0.58f, cy - s / 2, cx - s * 0.4f, cy + s / 2);
                canvas.drawRect(rect, paint);
                break;
            case REWIND:
                triangle(cx - s * 0.6f, cy - s * 0.4f, s * 0.6f, s * 0.8f, false);
                canvas.drawPath(path, paint);
                triangle(cx, cy - s * 0.4f, s * 0.6f, s * 0.8f, false);
                canvas.drawPath(path, paint);
                break;
            case FORWARD:
                triangle(cx - s * 0.6f, cy - s * 0.4f, s * 0.6f, s * 0.8f, true);
                canvas.drawPath(path, paint);
                triangle(cx, cy - s * 0.4f, s * 0.6f, s * 0.8f, true);
                canvas.drawPath(path, paint);
                break;
            case BACK:
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(Math.max(3f, s * 0.16f));
                paint.setStrokeCap(Paint.Cap.ROUND);
                path.reset();
                path.moveTo(cx + s * 0.25f, cy - s * 0.5f);
                path.lineTo(cx - s * 0.3f, cy);
                path.lineTo(cx + s * 0.25f, cy + s * 0.5f);
                canvas.drawPath(path, paint);
                break;
            case CLOSE:
                paint.setStyle(Paint.Style.STROKE);
                paint.setStrokeWidth(Math.max(3f, s * 0.16f));
                paint.setStrokeCap(Paint.Cap.ROUND);
                canvas.drawLine(cx - s * 0.4f, cy - s * 0.4f, cx + s * 0.4f, cy + s * 0.4f, paint);
                canvas.drawLine(cx + s * 0.4f, cy - s * 0.4f, cx - s * 0.4f, cy + s * 0.4f, paint);
                break;
            default:
                break;
        }
    }

    @Override
    public void setPressed(boolean pressed) {
        super.setPressed(pressed);
        invalidate();
    }
}
