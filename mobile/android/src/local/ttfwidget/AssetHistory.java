package local.ttfwidget;

import android.content.Context;
import android.content.SharedPreferences;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.List;

/**
 * 每日总资产留痕，供「本月攒下 = 本月 − 上个月最后一天」使用。
 * 存在独立的 asset_history 文件，不写 widget 配置，避免触发设置页刷新递归。
 */
final class AssetHistory {
    private static final String PREF = "asset_history";
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter KEY = DateTimeFormatter.ofPattern("yyyy-MM-dd", Locale.CHINA);

    private AssetHistory() {}

    private static SharedPreferences p(Context c) { return c.getSharedPreferences(PREF, 0); }

    static LocalDate today(long now) {
        return Instant.ofEpochMilli(now).atZone(ZONE).toLocalDate();
    }

    static boolean sameDay(long observedAt, long now) {
        return observedAt > 0 && today(observedAt).equals(today(now));
    }

    static List<AssetTrend.Point> trend(Context c, AssetTrend trend, LocalDate day) {
        Map<String, Object> records = ArchiveCache.totals(c);
        records.putAll(p(c).getAll());
        return trend.points(records, day);
    }

    static Map<String, ?> archiveRecords(Context c) { return p(c).getAll(); }

    static void recordFund(Context c, BigDecimal fund, long now) {
        if (fund != null) p(c).edit().putString("fund:" + today(now).format(KEY), fund.toPlainString()).apply();
    }

    /** 每天只保留最后一次总资产，跨月后即为上月末的近似值。 */
    static void record(Context c, BigDecimal total, long now) {
        if (total == null) return;
        p(c).edit().putString(today(now).format(KEY), total.toPlainString()).apply();
    }

    private static LocalDate prevMonthEnd(long now) {
        return today(now).withDayOfMonth(1).minusDays(1);
    }

    private static String manualKey(long now) {
        LocalDate d = prevMonthEnd(now);
        return "manual:" + d.getYear() + "-" + d.getMonthValue();
    }

    /** 手填的上月末总资产优先；否则取上个月有记录的最后一天。 */
    static String lastMonthEnd(Context c, long now) {
        String manual = p(c).getString(manualKey(now), "");
        if (!manual.isEmpty()) return manual;
        LocalDate d = prevMonthEnd(now);
        String prefix = String.format(Locale.CHINA, "%04d-%02d-", d.getYear(), d.getMonthValue());
        String bestKey = null, bestValue = null;
        for (Map.Entry<String, ?> e : p(c).getAll().entrySet()) {
            if (!(e.getValue() instanceof String) || !e.getKey().startsWith(prefix)) continue;
            if (bestKey == null || e.getKey().compareTo(bestKey) > 0) {
                bestKey = e.getKey();
                bestValue = (String) e.getValue();
            }
        }
        return bestValue;
    }

    /** The exact last calendar day, not an arbitrary earlier observation, is the comparison baseline. */
    static String exactLastMonthEnd(Context c, long now) {
        String manual = p(c).getString(manualKey(now), "");
        if (!manual.isEmpty()) return manual;
        String date = prevMonthEnd(now).format(KEY);
        String recorded = p(c).getString(date, "");
        return recorded.isEmpty() ? ArchiveCache.amount(c, "total", date) : recorded;
    }

    static AssetDelta monthlyDelta(Context c, BigDecimal current, long now) {
        return AssetDelta.between(current, AssetMath.num(exactLastMonthEnd(c, now)));
    }

    static String prevMonthShort(long now) {
        LocalDate d = prevMonthEnd(now);
        return String.format(Locale.CHINA, "%02d/%02d", d.getMonthValue(), d.getDayOfMonth());
    }

    /** Yesterday-vs-today total change; null when yesterday's observation is missing. */
    static String dayChange(Context c, BigDecimal current, long now) {
        if (current == null) return null;
        BigDecimal yesterday = AssetMath.num(p(c).getString(today(now).minusDays(1).format(KEY), ""));
        if (yesterday == null || yesterday.signum() <= 0) return null;
        BigDecimal percent = current.subtract(yesterday)
            .multiply(BigDecimal.valueOf(100))
            .divide(yesterday, 2, java.math.RoundingMode.HALF_UP);
        return (percent.signum() > 0 ? "+" : "") + percent.toPlainString() + "%";
    }

    static BigDecimal manual(Context c, long now) {
        return AssetMath.num(p(c).getString(manualKey(now), ""));
    }

    static void setManual(Context c, BigDecimal value, long now) {
        p(c).edit().putString(manualKey(now), value.toPlainString()).apply();
    }

    static String prevMonthLabel(long now) {
        LocalDate d = prevMonthEnd(now);
        return d.getYear() + "年" + d.getMonthValue() + "月末";
    }
}
