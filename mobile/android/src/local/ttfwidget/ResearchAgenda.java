package local.ttfwidget;

import android.content.Context;
import android.content.SharedPreferences;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class ResearchAgenda {
    private static final ZoneId ZONE = Widget.ZONE;

    static SharedPreferences store(Context c) { return c.getSharedPreferences("agenda", 0); }
    static String today() { return LocalDate.now(ZONE).toString(); }

    static void cacheSnapshot(SharedPreferences.Editor editor, JSONObject snapshot) {
        editor.putString("events", snapshot.optJSONArray("events").toString())
            .putString("firstDay", snapshot.optString("firstDay"))
            .putString("lastDay", snapshot.optString("lastDay"))
            .putBoolean("editable", snapshot.optBoolean("editable"))
            .putLong("lastSuccess", System.currentTimeMillis());
    }

    static JSONArray events(Context c) {
        try { return new JSONArray(store(c).getString("events", "[]")); }
        catch (JSONException e) { return new JSONArray(); }
    }
    static boolean overdue(JSONObject e) {
        return !e.optBoolean("done") && "deadline".equals(e.optString("kind")) &&
            e.optString("date").compareTo(today()) < 0;
    }
    static List<JSONObject> inRange(Context c, int days, boolean includeDone) {
        return inRange(events(c), today(), days, includeDone);
    }

    private static List<JSONObject> inRange(JSONArray all, String first, int days, boolean includeDone) {
        String last = LocalDate.parse(first).plusDays(days - 1).toString();
        List<JSONObject> result = new ArrayList<>();
        for (int i = 0; i < all.length(); i++) {
            JSONObject e = all.optJSONObject(i);
            if (e == null || (!includeDone && e.optBoolean("done"))) continue;
            String date = e.optString("date");
            if (date.length() == 10 && date.compareTo(last) <= 0 &&
                (date.compareTo(first) >= 0 || overdue(e))) result.add(e);
        }
        result.sort(Comparator.comparingInt((JSONObject e) -> overdue(e) ? 0 :
                e.optBoolean("done") ? 4 : "high".equals(e.optString("priority")) ? 1 :
                "low".equals(e.optString("priority")) ? 3 : 2)
            .thenComparing(e -> e.optString("date"))
            .thenComparing(e -> e.optString("start", "").isEmpty() ? "99:99" : e.optString("start")));
        return result;
    }
    static final class Upcoming {
        final int days;
        final List<JSONObject> events;

        Upcoming(int days, List<JSONObject> events) {
            this.days = days;
            this.events = events;
        }
    }

    static Upcoming upcoming(Context c) {
        JSONArray all = events(c);
        String day = today();
        for (int days : new int[]{7, 30, 365}) {
            List<JSONObject> filtered = inRange(all, day, days, false);
            if (!filtered.isEmpty() || days == 365) return new Upcoming(days, filtered);
        }
        throw new AssertionError("Missing widget date range");
    }


    static List<JSONObject> forWidget(Context context, WidgetDesign design) {
        JSONArray all = events(context);
        String day = today();
        if (design.agendaDays == 0) {
            for (int range : new int[]{7, 30, 365}) {
                List<JSONObject> filtered = filterWidget(all, design,
                    AgendaRange.of(LocalDate.parse(day), range, "", ""));
                if (filtered.size() >= (design.compactAgenda ? 2 : 4) || range == 365) return filtered;
            }
        }
        return filterWidget(all, design, AgendaRange.of(LocalDate.parse(day),
            design.agendaDays, design.agendaFrom, design.agendaTo));
    }

    private static List<JSONObject> filterWidget(JSONArray all, WidgetDesign design, AgendaRange window) {
        List<JSONObject> result = new ArrayList<>();
        for (int i = 0; i < all.length(); i++) {
            JSONObject event = all.optJSONObject(i);
            if (event == null || (!design.agendaIncludeDone && event.optBoolean("done"))) continue;
            String date = event.optString("date");
            try { LocalDate.parse(date); } catch (Exception ignored) { continue; }
            if (window.includes(date) || (design.agendaIncludeOverdue && overdue(event)))
                result.add(event);
        }
        // 排序：逾期最前 → 按剩余天数（日期+时间升序）→ 同一天再按重要性
        result.sort(Comparator.comparingInt((JSONObject event) -> event.optBoolean("done") ? 2
                : overdue(event) ? 0 : 1)
            .thenComparing(event -> event.optString("date"))
            .thenComparing(event -> event.optString("start").isEmpty() ? "99:99" : event.optString("start"))
            .thenComparingInt(event -> "high".equals(event.optString("priority")) ? 0
                : "low".equals(event.optString("priority")) ? 2 : 1));
        return result;
    }

    static List<JSONObject> forDashboard(Context context, WidgetDesign design, LocalDate today) {
        AgendaRange window = AgendaRange.of(today, design.agendaDays, design.agendaFrom, design.agendaTo);
        JSONArray all = events(context);
        List<JSONObject> result = new ArrayList<>();
        for (int i = 0; i < all.length(); i++) {
            JSONObject event = all.optJSONObject(i);
            if (event == null || (!design.agendaIncludeDone && event.optBoolean("done"))) continue;
            String day = event.optString("date");
            LocalDate date;
            try { date = LocalDate.parse(day); } catch (java.time.DateTimeException ignored) { continue; }
            boolean past = date.isBefore(today) && !event.optBoolean("done");
            if (past) {
                if (!design.agendaIncludeOverdue || !"deadline".equals(event.optString("kind"))) continue;
            } else if (!window.includes(day)) continue;
            result.add(event);
        }
        // 逾期最前 → 剩余时间升序 → 同一天按重要性
        result.sort(Comparator.comparingInt((JSONObject event) -> event.optBoolean("done") ? 2
                : LocalDate.parse(event.optString("date")).isBefore(today) ? 0 : 1)
            .thenComparing(event -> LocalDate.parse(event.optString("date")))
            .thenComparing(event -> event.optString("start").isEmpty() ? "99:99" : event.optString("start"))
            .thenComparingInt(event -> "high".equals(event.optString("priority")) ? 0
                : "low".equals(event.optString("priority")) ? 2 : 1));
        return result;
    }

    static String eventKey(JSONObject event) {
        JSONArray identity = new JSONArray().put(event.optString("id"))
            .put(event.optJSONObject("ref")).put(event.optString("date")).put(event.optString("kind"))
            .put(event.optString("start")).put(event.optString("title"));
        return java.util.UUID.nameUUIDFromBytes(identity.toString()
            .getBytes(java.nio.charset.StandardCharsets.UTF_8)).toString();
    }

    static JSONObject findEvent(Context context, String key) {
        if (key == null || key.length() != 36) return null;
        JSONArray all = events(context);
        for (int i = 0; i < all.length(); i++) {
            JSONObject event = all.optJSONObject(i);
            if (event != null && key.equals(eventKey(event))) return event;
        }
        return null;
    }

    static String title(JSONObject event) {
        String title = event.optString("title").replaceAll("[\\p{Cntrl}\\p{Zl}\\p{Zp}]+", " ").trim();
        return title.isEmpty() ? "未命名事项" : title;
    }

    static String priority(JSONObject event) {
        if (event.optBoolean("done")) return "已完成";
        if (overdue(event)) return "逾期";
        return "high".equals(event.optString("priority")) ? "重要" : "";
    }

    static String date(JSONObject event) {
        // R1：日期脏值统一交给 AgendaRange 做长度校验与降级，不再 substring 打爆更新。
        return AgendaRange.dateLabel(event.optString("date"), event.optString("start"), today());
    }

    static String emptyMessage(Context context) {
        SharedPreferences prefs = store(context);
        if (prefs.getString("url", "").isEmpty()) return "点此连接科研工作台";
        String day = today();
        return day.compareTo(prefs.getString("firstDay", "~")) >= 0
                && day.compareTo(prefs.getString("lastDay", "")) <= 0
            ? "未来一年暂无待办" : "打开日程查看同步状态";
    }
}
