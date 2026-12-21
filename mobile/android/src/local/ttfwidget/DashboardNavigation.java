package local.ttfwidget;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.Gravity;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** The main app shell. The pages retain independent scroll positions. */
final class DashboardNavigation extends LinearLayout {
    static final int OVERVIEW = 0, BANK = 1, FUND = 2, AGENDA = 3, SETTINGS = 4;
    static final int LINK_ICON = 6, SYNC_ICON = 7;
    // v2.5：BANK/FUND 是「资产子页」，底部只显示 3 个主 tab；子页顶部提供「‹ 返回资产」。
    private static final String[] LABELS = {"资产", "银行卡", "基金", "日程", "控制"};
    private final ScrollView[] scrolls = new ScrollView[LABELS.length];
    private final LinearLayout[] contents = new LinearLayout[LABELS.length];
    private final TextView[] tabs = new TextView[LABELS.length];
    private final int accent, muted, selectedBackground;
    private int selected;
    private final int[] pendingScroll = new int[LABELS.length];

    DashboardNavigation(Context context, int page, int surface, int line, int accent,
                        int muted, int selectedBackground) {
        super(context);
        java.util.Arrays.fill(pendingScroll, -1);
        this.accent = accent;
        this.muted = muted;
        this.selectedBackground = selectedBackground;
        setOrientation(VERTICAL);
        setBackgroundColor(page);
        FrameLayout pages = new FrameLayout(context);
        addView(pages, new LayoutParams(-1, 0, 1));
        for (int i = 0; i < LABELS.length; i++) {
            ScrollView scroll = new ScrollView(context);
            scroll.setFillViewport(true);
            scroll.setClipToPadding(false);
            scroll.setVerticalScrollBarEnabled(false);
            FrameLayout wrap = new FrameLayout(context);
            LinearLayout content = new LinearLayout(context) {
                @Override protected void onMeasure(int width, int height) {
                    int maximum = dp(580);
                    if (MeasureSpec.getSize(width) > maximum)
                        width = MeasureSpec.makeMeasureSpec(maximum, MeasureSpec.EXACTLY);
                    super.onMeasure(width, height);
                }
            };
            content.setOrientation(VERTICAL);
            content.setPadding(dp(18), dp(12), dp(18), dp(22));
            wrap.addView(content, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
            scroll.addView(wrap, new ScrollView.LayoutParams(-1, -2));
            pages.addView(scroll, new FrameLayout.LayoutParams(-1, -1));
            scrolls[i] = scroll;
            contents[i] = content;
        }
        android.view.View divider = new android.view.View(context);
        divider.setBackgroundColor(line);
        addView(divider, new LayoutParams(-1, dp(1)));
        LinearLayout navigation = new LinearLayout(context);
        navigation.setBackgroundColor(surface);
        navigation.setPadding(dp(8), dp(5), dp(8), dp(5));
        addView(navigation, new LayoutParams(-1, -2));
        for (int i = 0; i < LABELS.length; i++) {
            if (i == BANK || i == FUND) continue;
            final int pageIndex = i;
            TextView tab = new TextView(context);
            tab.setGravity(Gravity.CENTER);
            tab.setText(LABELS[i]);
            tab.setTextSize(12);
            tab.setMinHeight(dp(52));
            tab.setPadding(dp(2), dp(5), dp(2), dp(4));
            tab.setCompoundDrawablePadding(dp(2));
            tab.setFocusable(true);
            tab.setOnClickListener(v -> select(pageIndex));
            LayoutParams lp = new LayoutParams(0, -2, 1);
            lp.setMargins(dp(2), 0, dp(2), 0);
            navigation.addView(tab, lp);
            tabs[i] = tab;
        }
        select(OVERVIEW);
    }

    LinearLayout page(int index) { return contents[index]; }
    int selected() { return selected; }

    void select(int index) {
        selected = index >= 0 && index < tabs.length ? index : OVERVIEW;
        for (int i = 0; i < tabs.length; i++) {
            scrolls[i].setVisibility(i == selected ? VISIBLE : GONE);
            TextView tab = tabs[i];
            if (tab == null) continue;
            boolean active = i == selected || (i == OVERVIEW && (selected == BANK || selected == FUND));
            int color = active ? accent : muted;
            tab.setTextColor(color);
            tab.setSelected(active);
            tab.setTypeface(android.graphics.Typeface.DEFAULT, active ? 1 : 0);
            tab.setCompoundDrawablesWithIntrinsicBounds(null, new PageIcon(i, color, dp(21)), null, null);
            GradientDrawable pill = new GradientDrawable();
            pill.setColor(active ? selectedBackground : android.graphics.Color.TRANSPARENT);
            pill.setCornerRadius(dp(15));
            GradientDrawable mask = new GradientDrawable();
            mask.setCornerRadius(dp(15));
            mask.setColor(android.graphics.Color.WHITE);
            tab.setBackground(new RippleDrawable(ColorStateList.valueOf((accent & 0x00ffffff) | 0x24000000), pill, mask));
        }
        restoreSelected();
    }

    int[] scrollPositions() {
        int[] result = new int[scrolls.length];
        for (int i = 0; i < result.length; i++)
            result[i] = pendingScroll[i] >= 0 ? pendingScroll[i] : scrolls[i].getScrollY();
        return result;
    }

    void restoreScroll(int[] positions) {
        if (positions == null || positions.length < scrolls.length) return;
        System.arraycopy(positions, 0, pendingScroll, 0, scrolls.length);
        restoreSelected();
    }

    void scrollToTop(int page) {
        pendingScroll[page] = -1;
        scrolls[page].scrollTo(0, 0);
    }

    private void restoreSelected() {
        int page = selected;
        int target = pendingScroll[page];
        if (target < 0) return;
        ScrollView scroll = scrolls[page];
        scroll.post(() -> {
            if (selected != page || scroll.getHeight() == 0 || pendingScroll[page] != target) return;
            scroll.scrollTo(0, target);
            pendingScroll[page] = -1;
        });
    }

    private int dp(int size) { return Math.round(size * getResources().getDisplayMetrics().density); }

    static final class PageIcon extends Drawable {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int tab, size;
        PageIcon(int tab, int color, int size) {
            this.tab = tab;
            this.size = size;
            paint.setColor(color);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(1.65f);
            paint.setStrokeJoin(Paint.Join.ROUND);
            paint.setStrokeCap(Paint.Cap.ROUND);
        }
        @Override public void draw(Canvas canvas) {
            canvas.save();
            canvas.translate(getBounds().left, getBounds().top);
            canvas.scale(getBounds().width() / 24f, getBounds().height() / 24f);
            switch (tab) {
                case OVERVIEW:
                    canvas.drawRoundRect(3, 3, 10.5f, 10.5f, 1.4f, 1.4f, paint);
                    canvas.drawRoundRect(13.5f, 3, 21, 10.5f, 1.4f, 1.4f, paint);
                    canvas.drawRoundRect(3, 13.5f, 10.5f, 21, 1.4f, 1.4f, paint);
                    canvas.drawRoundRect(13.5f, 13.5f, 21, 21, 1.4f, 1.4f, paint);
                    break;
                case BANK:
                    canvas.drawRoundRect(2.5f, 5, 21.5f, 19, 3, 3, paint);
                    canvas.drawLine(2.5f, 10, 21.5f, 10, paint);
                    canvas.drawLine(6, 15, 10, 15, paint);
                    break;
                case FUND:
                    line(canvas, 3, 4, 3, 20, 21, 20);
                    line(canvas, 6, 15, 11, 10, 15, 13, 21, 6);
                    line(canvas, 16, 6, 21, 6, 21, 11);
                    break;
                case AGENDA:
                    canvas.drawRoundRect(3, 5, 21, 21, 2, 2, paint);
                    canvas.drawLine(3, 10, 21, 10, paint);
                    canvas.drawLine(8, 3, 8, 7, paint);
                    canvas.drawLine(16, 3, 16, 7, paint);
                    line(canvas, 8, 15, 11, 17.5f, 16, 13);
                    break;
                case LINK_ICON:
                    canvas.save();
                    canvas.rotate(-45, 12, 12);
                    canvas.drawRoundRect(2, 8, 11, 16, 4, 4, paint);
                    canvas.drawRoundRect(13, 8, 22, 16, 4, 4, paint);
                    canvas.drawLine(8, 12, 16, 12, paint);
                    canvas.restore();
                    break;
                case SYNC_ICON:
                    canvas.drawArc(4, 4, 20, 20, 192, 150, false, paint);
                    canvas.drawArc(4, 4, 20, 20, 12, 150, false, paint);
                    line(canvas, 16, 9, 20, 9, 20, 5);
                    line(canvas, 8, 15, 4, 15, 4, 19);
                    break;
                default:
                    canvas.drawCircle(12, 12, 3.2f, paint);
                    line(canvas, 9, 3, 15, 3, 15.8f, 6.4f, 19.1f, 7.1f, 21, 12,
                        19.1f, 16.9f, 15.8f, 17.6f, 15, 21, 9, 21, 8.2f, 17.6f, 4.9f, 16.9f,
                        3, 12, 4.9f, 7.1f, 8.2f, 6.4f, 9, 3);
            }
            canvas.restore();
        }
        private void line(Canvas canvas, float... points) {
            Path path = new Path();
            path.moveTo(points[0], points[1]);
            for (int i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
            canvas.drawPath(path, paint);
        }
        @Override public int getIntrinsicWidth() { return size; }
        @Override public int getIntrinsicHeight() { return size; }
        @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); }
        @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    }
}

