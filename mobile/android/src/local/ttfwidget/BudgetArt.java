package local.ttfwidget;

import android.graphics.Bitmap;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import java.math.BigDecimal;
import java.math.MathContext;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;
import static local.ttfwidget.Widget.MASK;

/**
 * v3.0 tall home widget. Live Canvas artwork based on the approved light iOS layout.
 * All amounts, financial history and event dates come from existing data sources.
 * Coordinates are in WidgetTypography's 960x1190 logical space.
 */
final class BudgetArt {
    static final int DAY_BACKGROUND = 0xf2DFE8F9;
    static final int NIGHT_BACKGROUND = 0xf2111B2B;
    private static final float R = 30f;

    private final WidgetTypography art;
    private final WidgetAmountScale scale;
    private final boolean dark;
    private final int ink, muted, subtle, stroke, blue, green, rose, iconBackground;
    /** 临近截止的判定天数，来自设置项「临近截止提醒颜色 · N 天内」，默认 3。 */
    private int urgentDays = 3;

    BudgetArt(WidgetTypography art, boolean dark, WidgetAmountScale scale) {
        this.art = art;
        this.dark = dark;
        this.scale = scale;
        ink = dark ? 0xffF1F5FF : 0xff101521;
        muted = dark ? 0xffB6C4DB : 0xff4C5667;
        subtle = dark ? 0xff92A5C0 : 0xff617087;
        stroke = dark ? 0xff354762 : 0xffD4DFF1;
        blue = dark ? 0xff82BBFF : 0xff106CE7;
        green = dark ? 0xff8BE5AC : 0xff087935;
        rose = dark ? 0xffFFA0A8 : 0xffB6293B;
        iconBackground = dark ? 0xff273D60 : 0xffDFEAFF;
    }

    /**
     * Approved layout:
     * total left + two stacked strategy amounts on right;
     * cash / CCB / monthly income;
     * daily budget left + overspend right;
     * four vertical research agenda rows.
     */
    void overview(String total, boolean hidden, List<AssetTrend.Point> history, AssetTrend trend,
                  LocalDate today, AssetDelta monthChange, String baseline) {
        panel(24, 26, 574, 345, 1, false);
        iconBox(53, 51, 62, iconBackground);
        stackIcon(84, 80, blue);
        art.text("总资产", ink, art.semibold, 36, 132, 93, 235, false);
        art.number(total, ink, 69, 55, 171, 486, false);
        if (monthChange != null) {
            art.text("较上月末（" + baseline + "）", muted, art.regular, 25, 57, 205, 190, false);
            deltaPill(monthChange, 253, 179, 542, 215, 26);
        } else {
            art.text(hidden ? "金额已隐藏" : "暂无上月末记录", muted,
                art.regular, 26, 57, 205, 266, false);
        }
        if (history != null) {
            art.text("总资产走势", ink, art.semibold, 22, 55, 241, 173, false);
            art.text(trend.summary(), muted, art.regular, 21, 544, 241, 285, true);
            drawTrend(history, trend.windowDays, 55, 252, 542, 309, 3.2f);
            art.text(shortDate(trend.start(today), trend.windowDays), muted, art.regular, 19, 55, 331, 125, false);
            art.text(shortDate(today, trend.windowDays), muted, art.regular, 19, 542, 331, 125, true);
        }
    }

    private void deltaPill(AssetDelta delta, float l, float t, float r, float b, int size) {
        int sign = delta == null ? 0 : scale.signOf(delta.difference);
        int tint = sign > 0 ? (dark ? 0xff462C3B : 0xffFBE6E9)
            : sign < 0 ? (dark ? 0xff214234 : 0xffDEF5E4)
            : (dark ? 0xff293C58 : 0xffE7EDF8);
        roundedPill(l, t, r, b, tint);
        String value = delta == null ? "—" : scale.change(delta);
        centered(value, changeColor(sign), art.semibold, size, (l + r) / 2,
            t + (b - t) * .72f, r - l - 16);
    }

    void strategy(String growth, AssetDelta growthDelta, String stable, AssetDelta stableDelta,
                  boolean hidden) {
        strategyCard(590, 26, 936, 178, "进取定投", growth, growthDelta, true, hidden);
        strategyCard(590, 193, 936, 345, "稳健理财", stable, stableDelta, false, hidden);
    }

    private void strategyCard(float l, float t, float r, float b, String name, String amount,
                              AssetDelta change, boolean growth, boolean hidden) {
        panel(l, t, r, b, growth ? 1 : 2, false);
        iconBox(l + 19, t + 18, 53, growth ? (dark ? 0xff3C355D : 0xffE9E5FF) : iconBackground);
        if (growth) investIcon(l + 45.5f, t + 44.5f, dark ? 0xffB2A8FF : 0xff5C57E6);
        else shieldIcon(l + 45.5f, t + 44.5f, blue);
        art.text(name, ink, art.semibold, 30, l + 86, t + 50, 190, false);
        chevron(r - 20, t + 48, subtle);
        art.number(amount, ink, 42, l + 85, t + 103, 241, false);
        if (!hidden) {
            art.text("较昨日", muted, art.regular, 22, l + 22, t + 133, 69, false);
            deltaPill(change, l + 98, t + 109, r - 18, t + 144, 24);
        }
    }

    void cash(String value, AssetDelta change, boolean hidden) {
        panel(24, 362, 320, 535, 1, false);
        iconBox(48, 385, 55, iconBackground);
        coinsIcon(75.5f, 412.5f, blue);
        art.text("活期宝", ink, art.semibold, 30, 118, 426, 179, false);
        chevron(297, 415, subtle);
        art.number(value, ink, 40, 50, 482, 251, false);
        if (!hidden) {
            art.text("较昨日", muted, art.regular, 21, 50, 519, 66, false);
            deltaPill(change, 120, 492, 301, 527, 23);
        }
    }

    void bank(String value, Bitmap logo) {
        panel(336, 362, 628, 535, 1, false);
        iconBox(361, 385, 55, iconBackground);
        bankLogo(388.5f, 412.5f, logo);
        art.text("建设银行卡", ink, art.semibold, 30, 431, 426, 183, false);
        chevron(605, 413, subtle);
        art.number(value, ink, 40, 363, 487, 234, false);
    }

    void income(String value, boolean hidden) {
        panel(644, 362, 936, 535, 3, false);
        iconBox(669, 385, 55, dark ? 0xff244738 : 0xffDDF6E6);
        arrow(696.5f, 412.5f, true, green);
        art.text("本月收入", ink, art.semibold, 30, 733, 426, 172, false);
        art.number(hidden ? MASK : value, ink, 40, 671, 487, 238, false);
    }

    void overspend(String value, boolean hidden, boolean positive) {
        panel(712, 553, 936, 697, 4, false);
        iconBox(736, 571, 51, dark ? 0xff3A2932 : 0xffFAF0F1);
        arrow(761.5f, 596.5f, false, rose);
        art.text("本月超支", ink, art.semibold, 30, 796, 606, 130, false);
        art.number(hidden ? MASK : value, positive ? rose : ink, 40, 740, 670, 176, false);
    }

    /** Bar length is the remaining BOC weekly budget fraction. */
    void week(String daily, String weekly, String remainingPercent, float remainingFraction,
              int days, boolean hidden) {
        panel(24, 553, 697, 697, 0, false);
        calendarIcon(60, 590, blue, 17);
        art.text("日预算", ink, art.semibold, 30, 94, 600, 180, false);
        String display = hidden ? MASK : "—".equals(daily) ? "—" : daily + " / 天";
        art.text(display, ink, art.semibold, 43, 52, 652, 207, false);
        art.fill(273, 581, 275, 666, 1, stroke);
        art.text("本周预算 " + (hidden ? MASK : weekly), muted, art.regular, 25,
            295, 609, 272, false);
        roundedPill(479, 628, 556, 663, iconBackground);
        centered(hidden ? MASK : remainingPercent, blue, art.amount, 28, 517, 655, 64);
        art.fill(571, 581, 573, 666, 1, stroke);
        art.text("剩余 " + days + " 天", muted, art.regular, 24, 587, 630, 95, false);
        float l = 295, r = 466, y = 647;
        art.fill(l, y - 7, r, y + 5, 6, dark ? 0xff3B424E : 0xffE0E7F1);
        if (!hidden && remainingFraction > 0) {
            float frac = Math.max(0, Math.min(1, remainingFraction));
            float to = l + (r - l) * frac;
            Paint p = art.paint;
            p.setStyle(Paint.Style.FILL);
            p.setShader(new LinearGradient(l, y, to, y,
                dark ? 0xff6F9BE8 : 0xff22B8F4, blue, Shader.TileMode.CLAMP));
            art.canvas.drawRoundRect(l, y - 7, to, y + 5, 6, 6, p);
            p.setShader(null);
        }
    }

    void agenda(List<JSONObject> events, String empty, LocalDate today, int maxRows, int urgent) {
        this.urgentDays = Math.max(0, Math.min(30, urgent));
        panel(24, 714, 936, 1167, 0, true);
        calendarIcon(62, 754, blue, 19);
        art.text("科研日程", ink, art.semibold, 34, 109, 766, 170, false);
        int count = events == null ? 0 : events.size();
        art.text("（共 " + count + " 项）", muted, art.regular, 27, 278, 764, 190, false);
        art.text("查看全部", muted, art.regular, 28, 886, 764, 130, true);
        chevron(915, 749, muted);
        if (count == 0) {
            art.text(empty == null || empty.isEmpty() ? "当前范围暂无日程" : empty,
                muted, art.regular, 27, 58, 848, 765, false);
            return;
        }
        int shown = Math.min(Math.min(4, WidgetDesign.clampRows(maxRows)), count);
        for (int i = 0; i < shown; i++) {
            JSONObject item = events.get(i);
            LocalDate date;
            try { date = LocalDate.parse(item.optString("date")); }
            catch (Exception e) { continue; }
            long days = AgendaRange.daysUntil(today, date);
            boolean done = item.optBoolean("done");
            boolean deadline = "deadline".equals(item.optString("kind"));
            int accent = statusColor(days, done);
            int bg = priorityBackground(item, done);
            float t = 795 + i * 89;
            if (i > 0) art.fill(55, t - 3, 911, t - 2, 0, stroke);
            roundedPill(55, t + 4, 183, t + 82, bg);
            centered(String.format(Locale.CHINA, "%02d/%02d", date.getMonthValue(), date.getDayOfMonth()),
                accent, art.semibold, 30, 119, t + 43, 118);
            centered(deadline ? "截止" : "全天", muted, art.regular, 26, 119, t + 76, 106);
            String title = ResearchAgenda.title(item);
            art.text(truncate(title, 30, 470), ink, art.semibold, 30, 206, t + 50, 480, false);
            String countdown = AgendaRange.countdown(days, deadline, done);
            roundedPill(743, t + 19, 908, t + 68, bg);
            centered(countdown, accent, art.semibold, 27, 825.5f, t + 53, 147);
        }
    }

    /** 三档共用的数据模型：同一套视觉，按高度裁掉靠后的区块。 */
    static final class Data {
        String total = "—", active = "—", growth = "—", stable = "—", ccb = "—",
            income = "—", daily = "—", weekly = "—", percent = "—", empty = "";
        AssetDelta monthChange, growthDelta, stableDelta, cashDelta;
        AssetTrend trend;
        List<AssetTrend.Point> history;
        float fraction;
        int days;
        boolean hidden;
        Bitmap ccbLogo;
        List<JSONObject> events;
        int urgentDays = 3;
        LocalDate today = LocalDate.now();
    }

    /** 中等尺寸（960×576）：总资产 + 两组策略 + 三卡 + 日预算，日程一条。 */
    void mid(Data d) {
        panel(20, 16, 556, 200, 1, false);
        iconBox(44, 34, 48, iconBackground);
        stackIcon(68, 58, blue);
        art.text("总资产", ink, art.semibold, 33, 106, 66, 148, false);
        art.number(d.total, ink, 57, 44, 136, 462, false);
        if (d.monthChange != null) {
            deltaPill(d.monthChange, 44, 149, 328, 187, 26);
        }
        art.eye(512, 58, muted, d.hidden);
        compactTrend(d, 342, 154, 527, 187);

        strategyMini(572, 16, 936, 104, "进取定投", d.growth, d.growthDelta, true, d.hidden);
        strategyMini(572, 112, 936, 200, "稳健理财", d.stable, d.stableDelta, false, d.hidden);

        moneyTile(20, 212, 320, 324, "活期宝", d.active, d.cashDelta, true, d.hidden, null);
        moneyTile(336, 212, 620, 324, "建设银行卡", d.ccb, null, false, d.hidden, d.ccbLogo);
        moneyTile(636, 212, 940, 324, "本月收入", d.income, null, false, d.hidden, null);

        budget(20, 336, 940, 428, d);
        strip(20, 440, 940, 560, d);
    }

    /** 小尺寸（960×420）：总资产、两组策略、活期宝、日预算与一条日程。 */
    void small(Data d) {
        panel(20, 12, 556, 176, 1, false);
        iconBox(42, 28, 44, iconBackground);
        stackIcon(64, 50, blue);
        art.text("总资产", ink, art.semibold, 33, 100, 58, 148, false);
        art.number(d.total, ink, 50, 42, 121, 464, false);
        if (d.monthChange != null) {
            deltaPill(d.monthChange, 42, 131, 327, 165, 24);
        }
        art.eye(512, 44, muted, d.hidden);
        compactTrend(d, 341, 134, 527, 164);

        strategyMini(572, 12, 936, 92, "进取定投", d.growth, d.growthDelta, true, d.hidden);
        strategyMini(572, 96, 936, 176, "稳健理财", d.stable, d.stableDelta, false, d.hidden);

        moneyTile(20, 188, 347, 290, "活期宝", d.active, d.cashDelta, true, d.hidden, null);
        budget(362, 188, 940, 290, d);
        strip(20, 302, 940, 408, d);
    }

    private void strategyMini(float l, float t, float r, float b, String name, String amount,
                              AssetDelta change, boolean growth, boolean hidden) {
        panel(l, t, r, b, growth ? 1 : 2, false);
        iconBox(l + 16, t + 14, 42, growth ? (dark ? 0xff3C355D : 0xffE9E5FF) : iconBackground);
        if (growth) investIcon(l + 37, t + 35, dark ? 0xffB2A8FF : 0xff5C57E6);
        else shieldIcon(l + 37, t + 35, blue);
        art.text(name, ink, art.semibold, 33, l + 72, t + 40, 170, false);
        art.number(amount, ink, 32, l + 18, t + 71, hidden ? 310 : 159, false);
        if (!hidden) {
            art.text("较昨日", muted, art.regular, 20, r - 20, t + 36, 81, true);
            String delta = change == null ? "—" : scale.change(change);
            int sign = change == null ? 0 : scale.signOf(change.difference);
            art.text(delta, changeColor(sign), art.semibold, 24, r - 18, t + 71, 162, true);
        }
    }

    private void moneyTile(float l, float t, float r, float b, String label, String value,
                           AssetDelta change, boolean compare, boolean hidden, Bitmap logo) {
        panel(l, t, r, b, logo == null && !compare ? 3 : 1, false);
        iconBox(l + 16, t + 11, 36, iconBackground);
        if (logo != null) bankLogo(l + 34, t + 29, logo);
        else coinsIcon(l + 34, t + 29, blue);
        art.text(label, ink, art.semibold, 30, l + 65, t + 38, r - l - 86, false);
        art.number(hidden ? MASK : value, ink, 34, l + 20, t + (compare ? 69 : 85), r - l - 40, false);
        if (compare && !hidden) {
            art.text("较昨日", muted, art.regular, 19, l + 19, b - 12, 61, false);
            deltaPill(change, l + 86, t + 75, r - 13, b - 5, 21);
        }
    }

    private void budget(float l, float t, float r, float b, Data d) {
        panel(l, t, r, b, 0, false);
        float h = b - t;
        calendarIcon(l + 26, t + h * 0.32f, blue, 14);
        art.text("日预算", ink, art.semibold, 33, l + 52, t + h * 0.40f, 180, false);
        String display = d.hidden ? MASK : "—".equals(d.daily) ? "—" : d.daily + "/天";
        art.text(display, ink, art.amount, 34, l + 24, t + h * 0.86f, 230, false);
        art.fill(l + 268, t + 12, l + 270, b - 10, 1, stroke);
        art.text("本周 " + (d.hidden ? MASK : d.weekly) + " · 剩" + d.days + "天", muted, art.regular, 33,
            l + 288, t + h * 0.40f, r - l - 300, false);
        art.text("还剩", muted, art.regular, 33, l + 288, t + h * 0.86f, 76, false);
        roundedPill(l + 368, t + h * 0.48f, l + 466, b - 10,
            dark ? 0xff273954 : 0xffE1EBFF);
        centered(d.hidden ? MASK : d.percent, blue, art.semibold, 36,
            l + 417, t + h * 0.84f, 92);
        float barL = l + 24, barR = r - 24, y = b - 6;
        art.fill(barL, y, barR, y + 5, 2.5f, dark ? 0xff3B424E : 0xffE0E7F1);
        if (!d.hidden && d.fraction > 0) {
            float to = barL + (barR - barL) * Math.max(0f, Math.min(1f, d.fraction));
            Paint p = art.paint;
            p.setStyle(Paint.Style.FILL);
            p.setShader(new LinearGradient(barL, y, to, y,
                dark ? 0xff6F9BE8 : 0xff9BBEEF, blue, Shader.TileMode.CLAMP));
            art.canvas.drawRoundRect(barL, y, to, y + 5, 2.5f, 2.5f, p);
            p.setShader(null);
        }
    }

    private void strip(float l, float t, float r, float b, Data d) {
        this.urgentDays = Math.max(0, Math.min(30, d.urgentDays));
        panel(l, t, r, b, 0, true);
        float h = b - t;
        calendarIcon(l + 22, t + h * 0.24f, blue, 13);
        art.text("科研日程", ink, art.semibold, 33, l + 44, t + h * 0.40f, 180, false);
        int count = d.events == null ? 0 : d.events.size();
        art.text("共" + count + "项", muted, art.regular, 33, l + 200, t + h * 0.40f, 110, false);
        if (count == 0) return;
        JSONObject item = d.events.get(0);
        LocalDate day;
        try { day = LocalDate.parse(item.optString("date")); } catch (Exception e) { return; }
        long days = AgendaRange.daysUntil(d.today, day);
        boolean done = item.optBoolean("done");
        int accent = statusColor(days, done), bg = priorityBackground(item, done);
        float cy = t + h * 0.74f;
        roundedPill(l + 18, cy - 26, l + 130, cy + 26, bg);
        centered(String.format(Locale.CHINA, "%02d/%02d", day.getMonthValue(), day.getDayOfMonth()),
            accent, art.semibold, 33, l + 74, cy + 11, 110);
        art.text(truncate(ResearchAgenda.title(item), 33, r - l - 420), ink, art.semibold, 33,
            l + 148, cy + 11, r - l - 420, false);
        String countdown = AgendaRange.countdown(days, "deadline".equals(item.optString("kind")), done);
        roundedPill(r - 176, cy - 26, r - 18, cy + 26, bg);
        centered(countdown, accent, art.semibold, 33, r - 97, cy + 11, 150);
    }

    void eye(boolean hidden) { art.eye(528, 83, muted, hidden); }

    private int changeColor(int sign) {
        return sign == 0 ? muted : sign > 0 ? rose : green;
    }

    /** 底色表达重要性：重要偏暖红、普通中性、低优先级压成灰；已完成统一压暗。 */
    private int priorityBackground(JSONObject item, boolean done) {
        if (done) return dark ? 0xff262A31 : 0xffF2F4F7;
        String priority = item.optString("priority");
        if ("high".equals(priority)) return dark ? 0xff3B2A2D : 0xffFCEEEF;
        if ("low".equals(priority)) return dark ? 0xff23262B : 0xffF3F4F6;
        return dark ? 0xff243044 : 0xffEEF3FB;
    }

    private int statusColor(long days, boolean done) {
        if (done) return subtle;
        if (days <= urgentDays) return dark ? 0xffF28189 : 0xffC7454F;
        if (days <= Math.max(14, urgentDays * 2)) return dark ? 0xffFFB785 : 0xffB25E00;
        if (days <= 60) return dark ? 0xff7FA6F2 : 0xff3C6FD8;
        return dark ? 0xffAEB6C2 : 0xff5F6672;
    }
    private int statusBackground(long days, boolean done) {
        if (done) return dark ? 0xff262A31 : 0xffF2F4F7;
        if (days <= urgentDays) return dark ? 0xff3A2A2F : 0xffFBF1F2;
        if (days <= Math.max(14, urgentDays * 2)) return dark ? 0xff3A3128 : 0xffFAF5EA;
        if (days <= 60) return dark ? 0xff243044 : 0xffEEF3FB;
        return dark ? 0xff262A31 : 0xffF2F4F7;
    }

    private void panel(float l, float t, float r, float b, int flavor, boolean agenda) {
        int startColor, endColor;
        if (dark) {
            startColor = flavor == 4 ? 0xff302431 : flavor == 3 ? 0xff243735 : 0xff253451;
            endColor = flavor == 4 ? 0xff272232 : flavor == 3 ? 0xff1C2C2E : 0xff1B2740;
            if (agenda) { startColor = 0xff24334B; endColor = 0xff1B2639; }
        } else {
            startColor = 0xffFAFCFF;
            endColor = flavor == 4 ? 0xffF8E9EF : flavor == 3 ? 0xffE5F5ED
                : flavor == 2 ? 0xffE9EFFD : 0xffEAF0FB;
            if (agenda) endColor = 0xffEAF0FC;
        }
        Paint p = art.paint;
        p.setStyle(Paint.Style.FILL);
        p.setColor(startColor);
        p.setShadowLayer(dark ? 14 : 20, 0, 8, dark ? 0x48000000 : 0x34426097);
        art.canvas.drawRoundRect(l, t, r, b, R, R, p);
        p.clearShadowLayer();
        p.setShader(new LinearGradient(l, t, r, b, startColor, endColor, Shader.TileMode.CLAMP));
        art.canvas.drawRoundRect(l, t, r, b, R, R, p);
        p.setShader(null);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(1f);
        p.setColor(dark ? stroke : 0xffFFFFFF);
        art.canvas.drawRoundRect(l + .5f, t + .5f, r - .5f, b - .5f, R, R, p);
        p.setStyle(Paint.Style.FILL);
    }

    private void iconBox(float l, float t, float size, int bg) {
        art.fill(l, t, l + size, t + size, 18, bg);
    }
    private void roundedPill(float l, float t, float r, float b, int bg) {
        art.fill(l, t, r, b, Math.min(21, (b - t) / 2), bg);
    }
    private void arrow(float x, float y, boolean down, int color) {
        art.canvas.save();
        art.stroke(color, 3.2f);
        float dir = down ? 1 : -1;
        art.canvas.drawLine(x, y - 12 * dir, x, y + 12 * dir, art.paint);
        art.polyline(x - 7, y + dir * 5, x, y + dir * 12, x + 7, y + dir * 5);
        art.paint.setStyle(Paint.Style.FILL);
        art.canvas.restore();
    }
    /** 三层叠放：26×24 网格，关于中心对称。 */
    private void stackIcon(float x, float y, int color) {
        art.canvas.save();
        art.stroke(color, 3.2f);
        art.polyline(x - 13, y - 3, x, y - 10, x + 13, y - 3, x, y + 4, x - 13, y - 3);
        art.polyline(x - 13, y + 2, x, y + 9, x + 13, y + 2);
        art.polyline(x - 13, y + 7, x, y + 14, x + 13, y + 7);
        art.paint.setStyle(Paint.Style.FILL);
        art.canvas.restore();
    }
    /** 进取定投：上行柱状图。 */
    private void investIcon(float x, float y, int color) {
        art.fill(x - 14, y + 2, x - 7, y + 12, 3, color);
        art.fill(x - 3, y - 5, x + 4, y + 12, 3, color);
        art.fill(x + 8, y - 12, x + 15, y + 12, 3, color);
    }
    /** 稳健理财：盾形 + 对勾。 */
    private void shieldIcon(float x, float y, int color) {
        Path shield = new Path();
        shield.moveTo(x - 10, y - 12);
        shield.lineTo(x + 10, y - 12);
        shield.lineTo(x + 10, y - 1);
        shield.quadTo(x + 10, y + 9, x, y + 13);
        shield.quadTo(x - 10, y + 9, x - 10, y - 1);
        shield.close();
        art.canvas.save();
        art.stroke(color, 3.2f);
        art.canvas.drawPath(shield, art.paint);
        art.polyline(x - 5, y - 1, x - 1, y + 3, x + 6, y - 5);
        art.paint.setStyle(Paint.Style.FILL);
        art.paint.setStyle(Paint.Style.FILL);
        art.canvas.restore();
    }
    /** 活期宝：¥ 硬币。小尺寸下两枚叠币会糊成一团，单枚 + ¥ 更清楚。 */
    private void coinsIcon(float x, float y, int color) {
        art.canvas.save();
        art.stroke(color, 3.2f);
        art.canvas.drawCircle(x, y, 12, art.paint);
        art.polyline(x - 5, y - 6, x, y - 1, x + 5, y - 6);
        art.canvas.drawLine(x, y - 1, x, y + 7, art.paint);
        art.canvas.drawLine(x - 5, y + 2, x + 5, y + 2, art.paint);
        art.canvas.drawLine(x - 5, y + 6, x + 5, y + 6, art.paint);
        art.paint.setStyle(Paint.Style.FILL);
        art.canvas.restore();
    }
    /** 直接贴银行 logo，不再套一层白色底板，和其他描边图标的视觉重量对齐。 */
    private void bankLogo(float x, float y, Bitmap mark) {
        if (mark == null) return;
        float scale = 29f / Math.max(mark.getWidth(), mark.getHeight());
        float halfW = mark.getWidth() * scale / 2f, halfH = mark.getHeight() * scale / 2f;
        art.paint.setColor(0xffffffff);
        art.canvas.drawBitmap(mark, null, new RectF(x - halfW, y - halfH, x + halfW, y + halfH), art.paint);
    }
    private void chevron(float x, float y, int color) {
        art.canvas.save(); art.stroke(color, 2.8f);
        art.polyline(x - 4, y - 7, x + 3, y, x - 4, y + 7);
        art.paint.setStyle(Paint.Style.FILL); art.canvas.restore();
    }
    private void calendarIcon(float x, float y, int color, float h) {
        art.canvas.save(); art.stroke(color, 3.2f);
        art.canvas.drawRoundRect(x - h, y - h * .72f, x + h, y + h * .88f, 5, 5, art.paint);
        art.canvas.drawLine(x - h, y - h * .18f, x + h, y - h * .18f, art.paint);
        art.canvas.drawLine(x - h * .45f, y - h * 1.05f, x - h * .45f, y - h * .52f, art.paint);
        art.canvas.drawLine(x + h * .45f, y - h * 1.05f, x + h * .45f, y - h * .52f, art.paint);
        art.paint.setStyle(Paint.Style.FILL); art.canvas.restore();
    }
    private static String shortDate(LocalDate date, int windowDays) {
        String prefix = windowDays > 365 ? date.getYear() + "/" : "";
        return prefix + date.getMonthValue() + "/" + date.getDayOfMonth();
    }

    private void compactTrend(Data d, float l, float header, float r, float b) {
        if (d.history == null) return;
        art.text("总资产走势", muted, art.regular, 18, r, header, r - l, true);
        drawTrend(d.history, d.trend.windowDays, l, header + 5, r, b, 2.8f);
    }

    /** Smooth interpolation through observed points, with the horizontal axis in calendar days. */
    private void drawTrend(List<AssetTrend.Point> points, int days,
                           float l, float t, float r, float b, float strokeWidth) {
        int n = points.size();
        if (n < 2) {
            art.text("历史记录不足", muted, art.regular, 19, r, b - 2, r - l, true);
            return;
        }
        BigDecimal minimum = points.get(0).amount, maximum = minimum;
        for (AssetTrend.Point point : points) {
            minimum = minimum.min(point.amount);
            maximum = maximum.max(point.amount);
        }
        BigDecimal span = maximum.subtract(minimum);
        int direction = scale.direction();
        double[] x = new double[n], y = new double[n];
        for (int i = 0; i < n; i++) {
            AssetTrend.Point point = points.get(i);
            x[i] = l + (r - l) * point.day / (days - 1d);
            double fraction = span.signum() == 0 || direction == 0 ? 0.5
                : point.amount.subtract(minimum).divide(span, MathContext.DECIMAL64).doubleValue();
            if (direction < 0) fraction = 1.0 - fraction;
            y[i] = b - 3 - (b - t - 6) * fraction;
        }
        double[] slopes = AssetTrend.slopes(x, y);
        Path line = new Path();
        line.moveTo((float) x[0], (float) y[0]);
        for (int i = 1; i < n; i++) {
            double third = (x[i] - x[i - 1]) / 3.0;
            line.cubicTo((float) (x[i - 1] + third), (float) (y[i - 1] + third * slopes[i - 1]),
                (float) (x[i] - third), (float) (y[i] - third * slopes[i]), (float) x[i], (float) y[i]);
        }
        Path fill = new Path(line);
        fill.lineTo((float) x[n - 1], b);
        fill.lineTo((float) x[0], b);
        fill.close();
        Paint p = art.paint;
        p.setStyle(Paint.Style.FILL);
        p.setShader(new LinearGradient(l, t, l, b,
            dark ? 0x7882BBFF : 0x781A78F3, dark ? 0x0082BBFF : 0x001A78F3, Shader.TileMode.CLAMP));
        art.canvas.drawPath(fill, p);
        p.setShader(null);
        art.stroke(blue, strokeWidth);
        art.canvas.drawPath(line, p);
        p.setStyle(Paint.Style.FILL);
        p.setColor(blue);
        art.canvas.drawCircle((float) x[n - 1], (float) y[n - 1], strokeWidth, p);
    }

    private void centered(String s, int color, Typeface type, float size, float cx, float y, float width) {
        art.paint.setTypeface(type); art.paint.setTextSize(size * art.fontScale);
        float measured = Math.min(width, art.paint.measureText(s));
        art.text(s, color, type, size, cx - measured / 2, y, width, false);
    }
    private String truncate(String s, float size, float maxWidth) {
        if (s == null) return "";
        art.paint.setTypeface(art.semibold); art.paint.setTextSize(size * art.fontScale);
        if (art.paint.measureText(s) <= maxWidth) return s;
        int end = s.length();
        while (end > 0 && art.paint.measureText(s.substring(0, end) + "…") > maxWidth)
            end = s.offsetByCodePoints(end, -1);
        return s.substring(0, end) + "…";
    }
}
