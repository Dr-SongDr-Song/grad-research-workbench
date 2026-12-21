package local.ttfwidget;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Map;
import java.util.TreeMap;

/** Imported computer history is a fallback and is never included in phone exports. */
final class ArchiveCache {
    private static final String PREF = "pc_asset_cache_v1";

    private ArchiveCache() {}

    static void replace(Context context, Map<String, String> records) {
        SharedPreferences.Editor edit = context.getSharedPreferences(PREF, 0).edit().clear();
        for (Map.Entry<String, String> entry : records.entrySet()) edit.putString(entry.getKey(), entry.getValue());
        if (!edit.commit()) throw new IllegalStateException("Cannot save archive");
    }

    static String amount(Context context, String metric, String date) {
        return context.getSharedPreferences(PREF, 0).getString(metric + ":" + date, "");
    }

    static Map<String, Object> totals(Context context) {
        Map<String, Object> totals = new TreeMap<>();
        for (Map.Entry<String, ?> entry : context.getSharedPreferences(PREF, 0).getAll().entrySet())
            if (entry.getKey().startsWith("total:")) totals.put(entry.getKey().substring(6), entry.getValue());
        return totals;
    }
}
