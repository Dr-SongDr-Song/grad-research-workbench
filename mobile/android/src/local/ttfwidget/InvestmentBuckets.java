package local.ttfwidget;

import android.content.Context;
import android.content.SharedPreferences;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * The present ttfund snapshot has no allocation by investment strategy. Manual
 * group values are deliberately independent of fundAssets and are NEVER added
 * to the account total a second time. Historical comparisons require genuine
 * previous-day values, so an unchanged old manual input is not recorded as a
 * fictitious refreshed value on later days.
 */
final class InvestmentBuckets {
    static final String GROWTH = "growth";
    static final String STABLE = "stable";
    static final String CASH = "cash";
    private static final String VALUES = "investment_buckets";
    private static final String HISTORY = "investment_bucket_history";
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd", Locale.CHINA);

    private InvestmentBuckets() {}
    private static String date(long time) { return Instant.ofEpochMilli(time).atZone(ZONE).toLocalDate().format(DATE); }
    private static SharedPreferences values(Context c) { return c.getSharedPreferences(VALUES, 0); }
    private static SharedPreferences history(Context c) { return c.getSharedPreferences(HISTORY, 0); }
    static java.util.Map<String, ?> archiveRecords(Context c) { return history(c).getAll(); }

    static BigDecimal value(Context c, String group) {
        if (!GROWTH.equals(group) && !STABLE.equals(group)) return null;
        return AssetMath.num(values(c).getString(group, ""));
    }

    static void set(Context c, String group, BigDecimal amount, long now) {
        if (!GROWTH.equals(group) && !STABLE.equals(group)) throw new IllegalArgumentException("Unknown group");
        if (amount != null && amount.signum() < 0) throw new IllegalArgumentException("Negative assets");
        values(c).edit().putString(group, amount == null ? "" : amount.toPlainString()).apply();
        if (amount == null) history(c).edit().remove(group + ":" + date(now)).apply();
        else history(c).edit().putString(group + ":" + date(now), amount.toPlainString()).apply();
    }

    /** Only store a cash snapshot when its actual acquisition date is today. */
    static void recordCash(Context c, BigDecimal cash, long fetchedAt, long now) {
        if (cash == null || !AssetHistory.sameDay(fetchedAt, now)) return;
        SharedPreferences records = history(c);
        String key = CASH + ":" + date(fetchedAt);
        String amount = cash.toPlainString();
        if (!amount.equals(records.getString(key, ""))) records.edit().putString(key, amount).apply();
    }

    static BigDecimal valueOn(Context c, String group, long now) {
        return AssetMath.num(history(c).getString(group + ":" + date(now), ""));
    }

    static AssetDelta yesterday(Context c, String group, BigDecimal amount, long now) {
        if (amount == null) return null;
        LocalDate prior = Instant.ofEpochMilli(now).atZone(ZONE).toLocalDate().minusDays(1);
        String date = prior.format(DATE);
        BigDecimal base = AssetMath.num(history(c).getString(group + ":" + date, ""));
        if (base == null && CASH.equals(group)) base = AssetMath.num(ArchiveCache.amount(c, group, date));
        return AssetDelta.between(amount, base);
    }
}
