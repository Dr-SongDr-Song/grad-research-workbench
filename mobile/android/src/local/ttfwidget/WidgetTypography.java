package local.ttfwidget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import java.util.regex.Pattern;

/** Artwork sized for the launcher, with text and icons corrected for its aspect ratio. */
final class WidgetTypography {
    static final float WIDTH = 960f;
    static final float HEIGHT = 576f;
    static final float AGENDA_TOP = 344f;
    static final float COMPACT_AGENDA_TOP = 400f;
    private static final Pattern NUMBER = Pattern.compile("[-+0-9.,%¥]+");

    static final int DAY_CANVAS = 0xffF9FAF7, DAY_CARD = 0xffEDF2EC, DAY_AGENDA = 0xffE6EFEC;
    static final int NIGHT_CANVAS = 0xff202624, NIGHT_CARD = 0xff2C3631, NIGHT_AGENDA = 0xff293938;

    static final float FALLBACK_ASPECT = 562f / 697f;
    private static final int BITMAP_PIXEL_LIMIT = 208_000;
    private final Bitmap bitmap;
    final Canvas canvas;
    final float verticalCorrection;
    private final float logicalHeight;
    final float fontScale;
    private final int canvasBg, cardBg, agendaBg;
    final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final boolean dark;
    final Typeface regular, semibold, amount;

    WidgetTypography(boolean dark, Typeface regular, Typeface semibold, Typeface amount,
                     float aspect, int requestedWidth) {
        this(dark, regular, semibold, amount, WidgetSizeTier.M, aspect, requestedWidth,
            dark ? NIGHT_CANVAS : DAY_CANVAS, dark ? NIGHT_CARD : DAY_CARD,
            dark ? NIGHT_AGENDA : DAY_AGENDA);
    }

    /** v2.5 多尺寸：逻辑高度/字号/画布色全部由调用方按 tier 传入，默认构造保持旧签名。 */
    WidgetTypography(boolean dark, Typeface regular, Typeface semibold, Typeface amount,
                     WidgetSizeTier tier, float aspect, int requestedWidth,
                     int canvasBg, int cardBg, int agendaBg) {
        this(dark, regular, semibold, amount, tier, aspect, requestedWidth, canvasBg, cardBg, agendaBg, 1f);
    }

    WidgetTypography(boolean dark, Typeface regular, Typeface semibold, Typeface amount,
                     WidgetSizeTier tier, float aspect, int requestedWidth,
                     int canvasBg, int cardBg, int agendaBg, float systemFontScale) {
        this.dark = dark;
        this.regular = regular;
        this.semibold = semibold;
        this.amount = amount;
        this.logicalHeight = tier == null ? HEIGHT : tier.logicalHeight;
        this.fontScale = (tier == null ? 1f : tier.fontScale)
            * Math.max(0.90f, Math.min(1.15f, systemFontScale));
        this.canvasBg = canvasBg;
        this.cardBg = cardBg;
        this.agendaBg = agendaBg;
        int pixelLimit = requestedWidth > 560 ? (tier == WidgetSizeTier.TALL ? 2_000_000 : 1_400_000) : BITMAP_PIXEL_LIMIT;
        int width = Math.min(requestedWidth, (int) Math.sqrt(pixelLimit * aspect));
        int height = (int) (width / aspect);
        bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        canvas = new Canvas(bitmap);
        float scaleX = width / WIDTH, scaleY = height / logicalHeight;
        verticalCorrection = scaleX / scaleY;
        canvas.scale(scaleX, scaleY);
        paint.setTextScaleX(scaleY / scaleX);
        paint.setFilterBitmap(true);
        fill(0, 0, WIDTH, logicalHeight, 40, canvasBg);
    }

    static float aspectFor(float width, float height) {
        float ratio = width / height;
        return width > 0 && height > 0 ? Math.max(0.40f, Math.min(4f, ratio)) : FALLBACK_ASPECT;
    }

    Bitmap bitmap() {
        return bitmap;
    }

    void upperPanel(float left, float width, float bottom, Drawable background) {
        if (background == null) return;
        background.setBounds((int) left, 13, (int) (left + width), (int) bottom - 8);
        background.draw(canvas);
    }

    /** 供 S 档紧凑布局绘制模块底板；小组件禁用 elevation，仅用底色表达层级。 */
    void panel(float left, float top, float right, float bottom, float radius, int color) {
        fill(left, top, right, bottom, radius, color);
    }

    void privacy(int color, boolean hidden) {
        privacy(color, hidden, false, 40);
    }

    void privacy(int color, boolean hidden, boolean agendaLayout) {
        privacy(color, hidden, agendaLayout, logicalHeight - 46);
    }

    void privacy(int color, boolean hidden, boolean agendaLayout, float panelBottom) {
        float x = agendaLayout ? 65 : 906;
        float y = agendaLayout ? panelBottom - 26 : 40;
        fill(x - 25, y - 20, x + 26, y + 21, 20, dark ? 0xff343E3A : 0xffE8EEEA);
        eye(x, y, color, hidden);
    }

    void header(float left, float width, float bottom, String label, int labelColor,
                String value, int valueColor, String status, int statusColor, int dotColor,
                String fundBalance, int fundColor, String dailyProfit, int profitColor) {
        if (bottom < 200) {
            compactHeader(left, width, label, labelColor, value, valueColor, status, statusColor,
                fundBalance, fundColor, dailyProfit, profitColor);
            return;
        }
        boolean hasDetails = !fundBalance.isEmpty() || !dailyProfit.isEmpty();
        float x = left + 24;
        fill(x, 29, x + 54, 83, 15, dark ? 0xff35453E : 0xffE4ECE6);
        layers(x + 27, 56, labelColor);
        float labelWidth = Math.min(width - 115, 857 - (x + 76));
        text(label, labelColor, semibold, 33, x + 76, 66, labelWidth, false);
        float size = hasDetails ? (width > 700 ? 106 : 92) : (width > 700 ? 118 : 102);
        if (hasDetails) size = Math.min(size, (bottom * 0.48f - 90) / (0.8f * verticalCorrection));
        number(value, valueColor, size, x, bottom * (hasDetails ? 0.48f : 0.60f), width - 48, false);
        if (!status.isEmpty()) {
            float y = bottom * (hasDetails ? 0.60f : 0.76f);
            paint.setColor(dotColor);
            startIcon(x + 15, y);
            canvas.drawCircle(x + 15, y, 7, paint);
            canvas.restore();
            text(status, statusColor, regular, 28, x + 36, y + 10, width - 67, false);
        }
        if (hasDetails) {
            float end = left + width - 24;
            float rule = bottom * 0.67f;
            fill(x, rule, end, rule + 2, 1, (labelColor & 0x00FFFFFF) | 0x30000000);
            float itemWidth = fundBalance.isEmpty() || dailyProfit.isEmpty() ? end - x : (end - x - 24) / 2;
            if (!fundBalance.isEmpty()) {
                detail("天天基金", fundBalance, x, itemWidth, bottom, labelColor, fundColor);
                x += itemWidth + 24;
            }
            if (!dailyProfit.isEmpty()) {
                detail("今日收益", dailyProfit, x, itemWidth, bottom, labelColor, profitColor);
            }
        }
    }

    private void detail(String label, String value, float x, float width, float bottom, int labelColor, int valueColor) {
        float labelSize = Math.min(23, bottom * 0.12f / verticalCorrection);
        float amountSize = Math.min(38, bottom * 0.17f / verticalCorrection);
        text(label, labelColor, semibold, labelSize, x, bottom * 0.78f, width, false);
        number(value, valueColor, amountSize, x, bottom * 0.93f, width, false);
    }

    void savings(float left, float width, float bottom, String label, int labelColor, String value,
                 int valueColor, String percent, int percentColor, float fraction) {
        if (bottom < 200) {
            compactSavings(left, width, label, labelColor, value, valueColor, percent, percentColor, fraction);
            return;
        }
        int divider = dark ? 0xff44524B : 0xffDBE4DE;
        float start = left + 25;
        float end = left + width - 25;
        wallet(start + 14, 65, labelColor);
        text(label, labelColor, semibold, 28, start + 46, 75,
            Math.min(end, 857) - start - 46, false);
        number(value, valueColor, width > 700 ? 80 : 58, start + 20, bottom * 0.48f, width - 70, false);
        float y = bottom * 0.70f;
        fill(start, bottom * 0.55f, end, bottom * 0.55f + 2, 1, divider);
        target(start + 15, y - 11, labelColor);
        text("攒钱进度", labelColor, semibold, 26, start + 47, y, (width - 50) / 2f - 47, false);
        number(percent, percentColor, 55, end, y + 11, (width - 66) / 2f, true);
        float barTop = bottom * 0.84f, barBottom = barTop + 13;
        fill(start, barTop, end, barBottom, 6.5f, dark ? 0xff414C46 : 0xffE1E8E2);
        if (fraction > 0) {
            float right = start + (end - start) * fraction;
            fill(start, barTop, right, barBottom, 6.5f, dark ? 0xffA4D5BE : 0xff38745D);
        }
    }

    void separator(float x, float bottom) {
        fill(x, 47, x + 2, bottom - 22, 1, dark ? 0xff44524B : 0xffDBE4DE);
    }

    void card(WidgetLayout.Module module, float left, float width, float top, float bottom,
              String label, String value, int labelColor, int valueColor, Bitmap mark, Drawable background) {
        if (background != null) {
            background.setBounds((int) left, (int) top, (int) (left + width), (int) bottom);
            background.draw(canvas);
        } else {
            fill(left, top, left + width, bottom, 24, cardBg);
        }
        float height = bottom - top;
        boolean tall = height > 220, compact = height < 150;
        float iconX = left + 37, iconY = top + (tall ? height * 0.29f : height < 100 ? 25 : compact ? 33 : 45);
        if (mark != null) bankIcon(iconX, iconY, mark);
        else if (module == WidgetLayout.Module.INCOME || module == WidgetLayout.Module.EXPENSE)
            cashIcon(iconX, iconY, module == WidgetLayout.Module.INCOME);
        else wallet(iconX, iconY, labelColor);
        text(label, labelColor, semibold, height < 100 ? 22 : 25,
            left + 63, iconY + 9, width - 76, false);
        float amountSize = tall ? 76 : height < 100 ? Math.min(42, 29 / verticalCorrection)
            : compact ? Math.min(51, 50 / verticalCorrection) : 51;
        float baseline = top + height * (tall ? 0.63f : 0.79f);
        number(value, valueColor, amountSize, left + 24, baseline, width - 38, false);
    }

    void compactHeader(float left, float width, float bottom, String label, int labelColor,
            String value, int valueColor, String status, int statusColor,
            String fundBalance, int fundColor, String dailyProfit, int profitColor) {
        float x = left + 24;
        fill(x, bottom * 0.08f, x + 40, bottom * 0.18f, 11, dark ? 0xff35453E : 0xffE4ECE6);
        layers(x + 20, bottom * 0.13f, labelColor);
        text(label, labelColor, semibold, 26, x + 56, bottom * 0.16f,
            Math.min(width - 105, 857 - x - 56), false);
        number(value, valueColor, 66, x, bottom * 0.48f, width > 700 ? width - 260 : width - 48, false);
        if (!status.isEmpty())
            text(status, statusColor, regular, 18, x, bottom * 0.62f, width - 48, false);
        if (!fundBalance.isEmpty() || !dailyProfit.isEmpty()) {
            fill(x, bottom * 0.66f, left + width - 24, bottom * 0.66f + 1, 1,
                dark ? 0xff44524B : 0xffDBE4DE);
            float y = bottom * 0.82f;
            float cellWidth = fundBalance.isEmpty() || dailyProfit.isEmpty() ? width - 48 : (width - 64) / 2;
            if (!fundBalance.isEmpty()) {
                text("天天基金", labelColor, semibold, 19, x, y, 84, false);
                number(fundBalance, fundColor, 24, x + 88, y, cellWidth - 88, false);
                x += cellWidth + 16;
            }
            if (!dailyProfit.isEmpty()) {
                text("今日收益", labelColor, semibold, 19, x, y, 84, false);
                number(dailyProfit, profitColor, 24, x + 88, y, cellWidth - 88, false);
            }
        }
    }

    private void compactHeader(float left, float width, String label, int labelColor,
            String value, int valueColor, String status, int statusColor,
            String fundBalance, int fundColor, String dailyProfit, int profitColor) {
        float x = left + 24;
        fill(x, 24, x + 40, 56, 11, dark ? 0xff35453E : 0xffE4ECE6);
        layers(x + 20, 40, labelColor);
        float titleWidth = Math.min(width - 105, 857 - x - 56);
        text(label, labelColor, semibold, 26, x + 56, 48, titleWidth, false);
        float valueWidth = width > 700 ? width - 260 : width - 48;
        number(value, valueColor, 66, x, 103, valueWidth, false);
        if (!status.isEmpty()) {
            float statusY = width > 700 ? 101 : 127;
            float statusX = width > 700 ? left + width - 195 : x;
            text(status, statusColor, regular, 18, statusX, statusY,
                width > 700 ? 175 : width - 48, false);
        }
        if (!fundBalance.isEmpty() || !dailyProfit.isEmpty()) {
            float y = 157;
            fill(x, 135, left + width - 24, 136, 1, dark ? 0xff44524B : 0xffDBE4DE);
            float cellWidth = fundBalance.isEmpty() || dailyProfit.isEmpty()
                ? width - 48 : (width - 64) / 2;
            if (!fundBalance.isEmpty()) {
                text("天天基金", labelColor, semibold, 19, x, y, 84, false);
                number(fundBalance, fundColor, 24, x + 88, y, cellWidth - 88, false);
                x += cellWidth + 16;
            }
            if (!dailyProfit.isEmpty()) {
                text("今日收益", labelColor, semibold, 19, x, y, 84, false);
                number(dailyProfit, profitColor, 24, x + 88, y, cellWidth - 88, false);
            }
        }
    }

    void compactSavings(float left, float width, float bottom, String label, int labelColor,
            String value, int valueColor, String percent, int percentColor, float fraction) {
        float start = left + 22, end = left + width - 26;
        wallet(start + 13, bottom * 0.10f, labelColor);
        text(label, labelColor, semibold, 24, start + 43, bottom * 0.12f, width - 90, false);
        number(value, valueColor, 64, start, bottom * 0.45f, width - 48, false);
        text("攒钱进度", labelColor, semibold, 21, start, bottom * 0.62f, width * 0.63f, false);
        number(percent, percentColor, 28, end, bottom * 0.63f, width * 0.32f, true);
        float barTop = bottom * 0.73f, barBottom = barTop + 11;
        fill(start, barTop, end, barBottom, 5.5f, dark ? 0xff414C46 : 0xffE1E8E2);
        if (fraction > 0)
            fill(start, barTop, start + (end - start) * fraction, barBottom, 5.5f,
                dark ? 0xffA4D5BE : 0xff38745D);
    }

    private void compactSavings(float left, float width, String label, int labelColor,
            String value, int valueColor, String percent, int percentColor, float fraction) {
        float start = left + 22, end = left + width - 26;
        wallet(start + 13, 30, labelColor);
        text(label, labelColor, semibold, 24, start + 43, 38, width - 90, false);
        number(value, valueColor, 64, start, 96, width - 48, false);
        text("攒钱进度", labelColor, semibold, 21, start, 126, width * 0.63f, false);
        number(percent, percentColor, 28, end, 127, width * 0.32f, true);
        fill(start, 144, end, 155, 5.5f, dark ? 0xff414C46 : 0xffE1E8E2);
        fill(start, 144, start + (end - start) * fraction, 155, 5.5f, dark ? 0xffA4D5BE : 0xff38745D);
    }

    void agenda(String[] titles, String[] dates, String[] priorities, int count, String fallback,
                int labelColor, int titleColor, int urgentColor) {
        agenda(titles, dates, priorities, count, fallback, labelColor, titleColor, urgentColor, "", 3, 556);
    }

    void agenda(String[] titles, String[] dates, String[] priorities, int count, String fallback,
                int labelColor, int titleColor, int urgentColor, String rangeLabel) {
        agenda(titles, dates, priorities, count, fallback, labelColor, titleColor, urgentColor, rangeLabel, 3, 556);
    }

    void agenda(String[] titles, String[] dates, String[] priorities, int count, String fallback,
                int labelColor, int titleColor, int urgentColor, String rangeLabel,
                int maxRows, float panelBottom) {
        agenda(titles, dates, priorities, count, fallback, labelColor, titleColor, urgentColor, rangeLabel,
            maxRows, AGENDA_TOP, panelBottom);
    }

    void agenda(String[] titles, String[] dates, String[] priorities, int count, String fallback,
                int labelColor, int titleColor, int urgentColor, String rangeLabel,
                int maxRows, float panelTop, float panelBottom) {
        int accent = dark ? 0xffB3DED0 : 0xff295B4E;
        int divider = dark ? 0xff445951 : 0xffCDDDD6;
        int rows = Math.max(1, maxRows);
        int visible = Math.min(titles.length, rows);
        float headerCenter = panelTop + 22;
        float headerBaseline = panelTop + 31;
        fill(16, panelTop, 944, panelBottom, 24, agendaBg);
        canvas.save();
        canvas.scale(1f, Math.min(verticalCorrection, 1.2f), 53, headerCenter);
        stroke(accent, 2.5f);
        canvas.drawRoundRect(42, headerCenter - 9, 64, headerCenter + 9, 4, 4, paint);
        canvas.drawLine(42, headerCenter - 3, 64, headerCenter - 3, paint);
        canvas.drawLine(47, headerCenter - 12, 47, headerCenter - 6, paint);
        canvas.drawLine(59, headerCenter - 12, 59, headerCenter - 6, paint);
        paint.setStyle(Paint.Style.FILL);
        canvas.restore();
        float headingSize = Math.min(26, 26 / verticalCorrection);
        String heading = "科研日程";
        text(heading, accent, Typeface.DEFAULT, headingSize, 77, headerBaseline, 160, false);
        float countLeft = 77 + paint.measureText(heading) + 20;
        text("共 " + count + " 项", labelColor, Typeface.DEFAULT, 20, countLeft, headerBaseline, 230, false);
        fill(628, panelTop + 5, 917, panelTop + 40, 17, dark ? 0xff38534A : 0xffCFDFD9);
        String rangeText = rangeLabel.isEmpty() ? "范围" : "范围 · " + rangeLabel;
        text(rangeText, accent, Typeface.DEFAULT, 23, 645, headerBaseline, 232, false);
        startIcon(895, headerCenter);
        stroke(accent, 2.5f);
        polyline(889, headerCenter - 3, 895, headerCenter + 3, 901, headerCenter - 3);
        paint.setStyle(Paint.Style.FILL);
        canvas.restore();
        float rowStart = panelTop + 45;
        fill(42, rowStart - 1, 917, rowStart, 1, divider);
        if (visible == 0) {
            text(fallback, labelColor, Typeface.DEFAULT, 26, 42, rowStart + 42, 838, false);
            return;
        }
        float rowHeight = (panelBottom - 46 - rowStart) / rows;
        for (int i = 0; i < visible; i++) {
            float top = rowStart + i * rowHeight;
            float center = top + rowHeight / 2;
            String date = dates[i].indexOf(' ') < 0 ? dates[i] + " 全天" : dates[i];
            boolean urgent = "重要".equals(priorities[i]) || "逾期".equals(priorities[i]);
            boolean flagged = !priorities[i].isEmpty();
            text(date, accent, Typeface.DEFAULT, 22, 42, center + 8, 160, false);
            fill(218, top + rowHeight * 0.23f, 219, top + rowHeight * 0.80f, 0, divider);
            float titleWidth = flagged ? 560 : 671;
            String title = titles[i];
            if (title.codePointCount(0, title.length()) > 120)
                title = title.substring(0, title.offsetByCodePoints(0, 120)) + "…";
            paint.setTypeface(Typeface.DEFAULT);
            paint.setTextSize(26 * fontScale);
            if (paint.measureText(title) > titleWidth) {
                int end = title.length();
                while (end > 0 && paint.measureText(title.substring(0, end) + "…") > titleWidth)
                    end = title.offsetByCodePoints(end, -1);
                title = title.substring(0, end) + "…";
            }
            text(title, titleColor, Typeface.DEFAULT, 26, 242, center + 9, titleWidth, false);
            if (flagged) {
                int flagColor = urgent ? urgentColor : accent;
                fill(830, center - 10, 916, center + 15, 10, (flagColor & 0x00FFFFFF) | 0x22000000);
                text(priorities[i], flagColor, Typeface.DEFAULT, 20, 846, center + 9, 56, false);
            }
            fill(42, top + rowHeight, 917, top + rowHeight + 1, 0, divider);
        }
        float footerY = panelBottom - 18;
        String remaining = count > visible ? "另有 " + (count - visible) + " 项 · 查看全部" : "查看全部";
        text(remaining, accent, Typeface.DEFAULT, 22, 889, footerY, 460, true);
        startIcon(912, footerY - 8);
        stroke(accent, 3);
        polyline(908, footerY - 15, 915, footerY - 8, 908, footerY - 1);
        paint.setStyle(Paint.Style.FILL);
        canvas.restore();
    }

    private void cashIcon(float x, float y, boolean income) {
        int ink = income ? (dark ? 0xffA4D5BE : 0xff347359) : (dark ? 0xffF0C39F : 0xff9A6038);
        cashIcon(x, y, income, ink);
    }

    void cashIcon(float x, float y, boolean income, int ink) {
        startIcon(x, y);
        stroke(ink, 3.5f);
        canvas.drawCircle(x, y, 16, paint);
        int dir = income ? -1 : 1;
        canvas.drawLine(x, y - 7, x, y + 7, paint);
        polyline(x - 6, y + dir, x, y + dir * 7, x + 6, y + dir);
        paint.setStyle(Paint.Style.FILL);
        canvas.restore();
    }

    void number(String value, int color, float size, float x, float y, float width, boolean right) {
        boolean numeric = NUMBER.matcher(value).matches();
        text(value, color, numeric ? amount : semibold, numeric ? size : size * 0.63f, x, y, width, right);
    }

    void text(String value, int color, Typeface type, float size, float x,
                      float y, float width, boolean right) {
        // R5：理论上不会出现 0 宽，但一旦出现必须直接返回，避免 Canvas 绘制异常。
        if (value == null || value.isEmpty() || width <= 0 || size <= 0) return;
        float scaled = size * fontScale;
        paint.setTypeface(type);
        paint.setTextSize(scaled);
        float measured = paint.measureText(value);
        if (measured > width) paint.setTextSize(scaled * width / measured);
        paint.setColor(color);
        canvas.drawText(value, right ? x - paint.measureText(value) : x, y, paint);
    }

    void fill(float l, float t, float r, float b, float radius, int color) {
        if (r <= l) return;
        paint.setColor(color);
        canvas.drawRoundRect(l, t, r, b, radius, radius, paint);
    }

    void stroke(int color, float thickness) {
        paint.setColor(color);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(thickness);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
    }

    void polyline(float... points) {
        Path path = new Path();
        path.moveTo(points[0], points[1]);
        for (int i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
        canvas.drawPath(path, paint);
    }

    void startIcon(float x, float y) {
        canvas.save();
        canvas.scale(1f, verticalCorrection, x, y);
    }

    void layers(float x, float y, int color) {
        startIcon(x, y);
        stroke(color, 3);
        polyline(x - 16, y - 7, x, y - 16, x + 16, y - 7, x, y + 2, x - 16, y - 7);
        polyline(x - 16, y, x, y + 9, x + 16, y);
        polyline(x - 16, y + 7, x, y + 16, x + 16, y + 7);
        paint.setStyle(Paint.Style.FILL);
        canvas.restore();
    }

    void eye(float x, float y, int color, boolean hidden) {
        startIcon(x, y);
        stroke(color, 3);
        Path outline = new Path();
        outline.moveTo(x - 19, y);
        outline.cubicTo(x - 9, y - 14, x + 9, y - 14, x + 19, y);
        outline.cubicTo(x + 9, y + 14, x - 9, y + 14, x - 19, y);
        canvas.drawPath(outline, paint);
        if (hidden) canvas.drawLine(x - 15, y - 13, x + 15, y + 13, paint);
        else canvas.drawCircle(x, y, 5, paint);
        paint.setStyle(Paint.Style.FILL);
        canvas.restore();
    }

    private void wallet(float x, float y, int color) {
        startIcon(x, y);
        stroke(color, 3.6f);
        polyline(x - 14, y - 9, x + 4, y - 15, x + 9, y - 11);
        canvas.drawRoundRect(x - 16, y - 10, x + 16, y + 13, 4, 4, paint);
        canvas.drawLine(x + 8, y + 1, x + 14, y + 1, paint);
        paint.setStyle(Paint.Style.FILL);
        canvas.restore();
    }

    private void target(float x, float y, int color) {
        startIcon(x, y);
        stroke(color, 3);
        canvas.drawCircle(x, y, 13, paint);
        canvas.drawLine(x + 2, y - 2, x + 12, y - 12, paint);
        paint.setStyle(Paint.Style.FILL);
        canvas.drawCircle(x, y, 3, paint);
        canvas.restore();
    }

    void bankIcon(float x, float y, Bitmap mark) {
        startIcon(x, y);
        fill(x - 20, y - 20, x + 20, y + 20, 11, dark ? 0xffF2F6FD : 0xDFFFFFFF);
        paint.setColor(0xffFFFFFF);
        float scale = 32f / Math.max(mark.getWidth(), mark.getHeight());
        float halfWidth = mark.getWidth() * scale / 2;
        float halfHeight = mark.getHeight() * scale / 2;
        canvas.drawBitmap(mark, null,
            new RectF(x - halfWidth, y - halfHeight, x + halfWidth, y + halfHeight), paint);
        canvas.restore();
    }
}





