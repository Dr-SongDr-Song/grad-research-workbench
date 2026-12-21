package local.ttfwidget;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;
import java.util.TreeMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** Transfers only dated amounts and classifications through the system file picker. */
final class ArchiveHistory {
    private static final int MAX_BYTES = 8 * 1024 * 1024;

    private ArchiveHistory() {}

    static byte[] exportPhone(Context context) throws Exception {
        BankStore.recordDailyBalances(context, System.currentTimeMillis());
        return phoneHistory(context).put("exportedAt", Instant.now().toString()).toString().getBytes(StandardCharsets.UTF_8);
    }

    static JSONObject phoneHistory(Context context) throws Exception {
        Map<String, String> records = new TreeMap<>();
        for (Map.Entry<String, ?> entry : AssetHistory.archiveRecords(context).entrySet()) {
            String key = entry.getKey();
            if (key.startsWith("fund:")) add(records, "fund", key.substring(5), entry.getValue());
            else add(records, "total", key, entry.getValue());
        }
        addGroups(records, InvestmentBuckets.archiveRecords(context));
        addGroups(records, FundGroups.archiveRecords(context));

        JSONArray amounts = new JSONArray();
        for (Map.Entry<String, String> entry : records.entrySet()) {
            String[] key = entry.getKey().split(":", 2);
            amounts.put(new JSONObject().put("metric", key[0]).put("date", key[1]).put("amount", entry.getValue()));
        }
        return new JSONObject().put("format", "asset-history-phone-v1").put("amounts", amounts)
            .put("banks", BankStore.archiveBalances(context))
            .put("fundTags", new JSONObject(new TreeMap<>(FundGroups.archiveTags(context))));
    }

    private static void addGroups(Map<String, String> records, Map<String, ?> values) {
        for (Map.Entry<String, ?> entry : values.entrySet()) {
            String[] parts = entry.getKey().split(":", 2);
            if (parts.length == 2) add(records, parts[0], parts[1], entry.getValue());
        }
    }

    private static boolean add(Map<String, String> records, String metric, String date, Object raw) {
        if (!metric.equals("total") && !metric.equals("fund") && !metric.equals("cash")
                && !metric.equals("growth") && !metric.equals("stable")) return false;
        try {
            if (date.length() != 10 || !LocalDate.parse(date).toString().equals(date)) return false;
        } catch (RuntimeException e) { return false; }
        BigDecimal value = raw instanceof String ? AssetMath.num((String) raw) : null;
        if (value == null) return false;
        records.put(metric + ":" + date, value.toPlainString());
        return true;
    }

    static int importCache(Context context, InputStream source) throws Exception {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        byte[] block = new byte[8192];
        int count;
        while ((count = source.read(block)) != -1) {
            if (data.size() + count > MAX_BYTES) throw new IllegalArgumentException("Archive too large");
            data.write(block, 0, count);
        }
        return importCache(context, new JSONObject(new String(data.toByteArray(), StandardCharsets.UTF_8)));
    }

    static int importCache(Context context, JSONObject document) throws Exception {
        if (!"asset-history-pc-v1".equals(document.optString("format")))
            throw new IllegalArgumentException("Unknown archive format");
        Map<String, String> records = new TreeMap<>();
        JSONArray rows = document.getJSONArray("amounts");
        for (int i = 0; i < rows.length(); i++) {
            JSONObject row = rows.getJSONObject(i);
            if (!add(records, row.getString("metric"), row.getString("date"), row.getString("amount")))
                throw new IllegalArgumentException("Invalid amount");
        }
        if (records.isEmpty()) return 0;
        ArchiveCache.replace(context, records);
        return records.size();
    }
}
