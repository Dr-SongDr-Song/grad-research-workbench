package local.ttfwidget;

import android.content.SharedPreferences;

final class WidgetDesign {
    WidgetLayout layout;
    final int[] metrics = new int[3];
    final int[] colors = new int[3];
    int theme;
    int agendaDays, agendaUrgentDays, agendaRows;
    String agendaFrom, agendaTo;
    boolean agendaIncludeDone, agendaIncludeOverdue, compactAgenda;
    boolean showFundBalance, showDailyProfit, showAgenda;
    final AssetTrend assetTrend;

    WidgetDesign(SharedPreferences prefs) {
        for (int i = 0; i < metrics.length; i++) {
            metrics[i] = Metrics.metric(prefs, i);
            colors[i] = Metrics.color(prefs, i);
        }
        layout = WidgetLayout.decode(prefs.getString("widgetModulesV1", ""), metrics[2] != BankMetrics.DUAL_BANK);
        theme = Math.max(0, Math.min(2, prefs.getInt("widgetTheme", 0)));
        showFundBalance = prefs.getBoolean("widgetShowFundBalance", true);
        showDailyProfit = prefs.getBoolean("widgetShowDailyProfit", true);
        showAgenda = prefs.getBoolean("widgetShowResearchAgenda", true);
        assetTrend = new AssetTrend(prefs.getInt(AssetTrend.WINDOW_KEY, AssetTrend.DEFAULT_WINDOW),
            prefs.getInt(AssetTrend.STEP_KEY, AssetTrend.DEFAULT_STEP));
        agendaDays = AgendaRange.validDays(prefs.getInt("widgetAgendaDays", 0));
        agendaUrgentDays = Math.max(0, Math.min(30, prefs.getInt("widgetAgendaUrgentDays", 7)));
        String today = java.time.LocalDate.now(Widget.ZONE).toString();
        agendaFrom = prefs.getString("widgetAgendaFrom", today);
        agendaTo = prefs.getString("widgetAgendaTo", today);
        agendaIncludeDone = prefs.getBoolean("widgetAgendaIncludeDone", false);
        agendaIncludeOverdue = prefs.getBoolean("widgetAgendaIncludeOverdue", true);
        compactAgenda = prefs.getBoolean("widgetTwoAgendaRows", false);
        // v4.2：条数改为可配置（1~4）。旧版只有 "两行" 开关，读到它就按 2 条兼容。
        agendaRows = clampRows(prefs.getInt("widgetAgendaRows", compactAgenda ? 2 : 4));
    }

    void resetLayout() {
        layout = WidgetLayout.defaults(false);
        theme = 0;
        showFundBalance = showDailyProfit = true;
        for (int i = 0; i < metrics.length; i++) {
            metrics[i] = Metrics.defaultMetric(i);
            colors[i] = 0;
        }
    }

    void resetAgenda() {
        showAgenda = true;
        agendaDays = 0;
        agendaUrgentDays = 7;
        agendaRows = 4;
        agendaFrom = agendaTo = java.time.LocalDate.now(Widget.ZONE).toString();
        agendaIncludeDone = false;
        agendaIncludeOverdue = true;
        compactAgenda = false;
    }

    void saveLayout(SharedPreferences prefs) {
        SharedPreferences.Editor edit = prefs.edit().putString("widgetModulesV1", layout.encode())
            .putInt("widgetTheme", theme)
            .putBoolean("widgetShowFundBalance", showFundBalance)
            .putBoolean("widgetShowDailyProfit", showDailyProfit);
        for (int i = 0; i < metrics.length; i++)
            edit.putInt("metric" + i, metrics[i]).putInt("color" + i, colors[i]);
        edit.apply();
    }

    void saveAgenda(SharedPreferences prefs) {
        prefs.edit().putBoolean("widgetShowResearchAgenda", showAgenda)
            .putInt("widgetAgendaDays", agendaDays).putString("widgetAgendaFrom", agendaFrom)
            .putString("widgetAgendaTo", agendaTo).putBoolean("widgetAgendaIncludeDone", agendaIncludeDone)
            .putBoolean("widgetAgendaIncludeOverdue", agendaIncludeOverdue)
            .putBoolean("widgetTwoAgendaRows", compactAgenda)
            .putInt("widgetAgendaUrgentDays", agendaUrgentDays)
            .putInt("widgetAgendaRows", agendaRows).apply();
    }

    static int clampRows(int value) {
        return Math.max(1, Math.min(4, value));
    }
}
