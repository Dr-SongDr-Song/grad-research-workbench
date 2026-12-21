package local.ttfwidget;

import android.content.Context;
import android.content.SharedPreferences;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 逐只基金的策略分组。
 *
 * <p>同步快照的 {@code fundHoldings} 提供每只基金的名称、代码和金额（来自 ACCOUNT_HOLDING
 * 的 holding_list，不是估算）。而「这只是进取还是稳健」是用户自己的分类，接口不给，
 * 所以这里用名称规则给默认值，并允许逐个改写覆盖。</p>
 */
final class FundGroups {
    static final String GROWTH = FundRules.GROWTH;
    static final String STABLE = FundRules.STABLE;
    static final String EXCLUDED = FundRules.EXCLUDED;

    private static final String TAGS = "fundGroupTags";
    private static final String HISTORY = "fundGroupHistory";
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd", Locale.CHINA);

    static final class Row {
        final String code, name, tag;
        final BigDecimal value;

        Row(String code, String name, BigDecimal value, String tag) {
            this.code = code;
            this.name = name;
            this.value = value;
            this.tag = tag;
        }

        String label() {
            return STABLE.equals(tag) ? "稳健" : EXCLUDED.equals(tag) ? "不计入" : "进取";
        }
    }

    private FundGroups() {}

    static java.util.Map<String, ?> archiveRecords(Context c) {
        return c.getSharedPreferences(HISTORY, 0).getAll();
    }

    static java.util.Map<String, ?> archiveTags(Context c) {
        return c.getSharedPreferences(TAGS, 0).getAll();
    }

    static List<Row> rows(Context c, JSONObject snapshot) {
        List<Row> out = new ArrayList<>();
        if (snapshot == null) return out;
        JSONArray array = snapshot.optJSONArray("fundHoldings");
        if (array == null) return out;
        SharedPreferences tags = c.getSharedPreferences(TAGS, 0);
        for (int i = 0; i < array.length(); i++) {
            JSONObject item = array.optJSONObject(i);
            if (item == null) continue;
            String code = item.optString("code", "");
            String name = item.optString("name", "");
            BigDecimal value = AssetMath.num(item.optString("value", ""));
            if (value == null) continue;
            out.add(new Row(code, name, value, tagFor(tags, code, name)));
        }
        return out;
    }

    static String tagFor(SharedPreferences tags, String code, String name) {
        String saved = code.isEmpty() ? "" : tags.getString(code, "");
        if (FundRules.valid(saved)) return saved;
        return defaultTag(name);
    }

    static String defaultTag(String name) {
        return FundRules.defaultTag(name);
    }

    static void set(Context c, String code, String tag) {
        if (code == null || code.isEmpty()) return;
        c.getSharedPreferences(TAGS, 0).edit().putString(code, tag).apply();
    }

    static void clear(Context c, String code) {
        if (code == null || code.isEmpty()) return;
        c.getSharedPreferences(TAGS, 0).edit().remove(code).apply();
    }

    /**
     * 该组当前总额；快照里没有逐只明细时返回 null，调用方回退到手动填写的值。
     * 空组（例如把某只改成不计入后稳健没有成员）返回 0 而不是 null。
     */
    static BigDecimal total(Context c, JSONObject snapshot, String group) {
        if (snapshot == null || snapshot.optJSONArray("fundHoldings") == null) return null;
        BigDecimal sum = null;
        for (Row row : rows(c, snapshot)) {
            if (!group.equals(row.tag)) continue;
            sum = sum == null ? row.value : sum.add(row.value);
        }
        return sum == null ? BigDecimal.ZERO : sum;
    }

    static int count(Context c, JSONObject snapshot, String group) {
        int n = 0;
        for (Row row : rows(c, snapshot)) if (group.equals(row.tag)) n++;
        return n;
    }

    /** 只有当日采集的持仓才能更新当日分组记录。以当天最新可用的分组总额为准。 */
    static void recordDay(Context c, JSONObject snapshot, long fetchedAt, long now) {
        if (!AssetHistory.sameDay(fetchedAt, now) || snapshot.optJSONArray("fundHoldings") == null) return;
        BigDecimal growth = BigDecimal.ZERO, stable = BigDecimal.ZERO;
        for (Row row : rows(c, snapshot)) {
            if (GROWTH.equals(row.tag)) growth = growth.add(row.value);
            if (STABLE.equals(row.tag)) stable = stable.add(row.value);
        }
        SharedPreferences history = c.getSharedPreferences(HISTORY, 0);
        String today = date(now);
        String growthKey = GROWTH + ":" + today, stableKey = STABLE + ":" + today;
        String growthValue = growth.toPlainString(), stableValue = stable.toPlainString();
        if (growthValue.equals(history.getString(growthKey, ""))
                && stableValue.equals(history.getString(stableKey, ""))) return;
        history.edit().putString(growthKey, growthValue).putString(stableKey, stableValue).apply();
    }

    static AssetDelta yesterday(Context c, String group, BigDecimal amount, long now) {
        if (amount == null) return null;
        SharedPreferences history = c.getSharedPreferences(HISTORY, 0);
        String prior = Instant.ofEpochMilli(now).atZone(ZONE).toLocalDate().minusDays(1).format(DATE);
        BigDecimal base = AssetMath.num(history.getString(group + ":" + prior, ""));
        if (base == null) base = AssetMath.num(ArchiveCache.amount(c, group, prior));
        return AssetDelta.between(amount, base);
    }

    private static String date(long time) {
        return Instant.ofEpochMilli(time).atZone(ZONE).toLocalDate().format(DATE);
    }
}
