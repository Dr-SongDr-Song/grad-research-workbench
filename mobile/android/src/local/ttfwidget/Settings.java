package local.ttfwidget;
import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.graphics.Insets;
import android.content.res.ColorStateList;
import java.math.BigDecimal;
import java.time.LocalDate;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.text.InputType;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.*;
import android.content.SharedPreferences;
import java.net.URI;
import local.ttfwidget.bank.BankSmsParser;

public class Settings extends Activity {
    private static final int EXPORT_ASSET_HISTORY = 2101, IMPORT_ASSET_CACHE = 2102;
    private static final int HERO_TEXT = 0xffF5F8FF;
    private static final int HERO_SECONDARY = 0xffCDDCF6;
    private TextView total, daily, monthly, timestamp, overall, overviewFund, overviewBanks, overviewStamp;
    private TextView bankTotalAmount, displayPreference, multiplierPreference, assetTrendPreference, smsPreference, assetSyncPreference, workbenchPreference;
    private TextView savedAmount, savingsDetail;
    private ProgressBar savingsBar;
    private Button goal, baseline;
    private TextView budgetWeekRow, budgetIncomeRow, budgetOverspendRow, budgetRemain;
    private TextView investmentGrowth, investmentStable;
    private boolean night, lastNight, listenersRegistered;
    private int pageColor, surfaceColor, textColor, mutedColor, accentColor, lineColor, tintColor;
    private TextView bankSummary, combinedTotal, bankDiag;
    private LinearLayout bankAccounts;
    private final TextView[] extra = new TextView[Metrics.KEYS.length];
    private SharedPreferences config;
    private Button refresh;
    private TextView statusText, statusSub;
    private ProgressBar statusProgress;
    static final String OPEN_AGENDA = "local.ttfwidget.OPEN_AGENDA";
    static final String OPEN_WIDGET_RANGE = "local.ttfwidget.OPEN_WIDGET_RANGE";
    static final String OPEN_AGENDA_ITEM = "local.ttfwidget.OPEN_AGENDA_ITEM";
    static final String OPEN_BUDGET = "local.ttfwidget.OPEN_BUDGET";
    static final String OPEN_INVESTMENT = "local.ttfwidget.OPEN_INVESTMENT";
    static final String INVESTMENT_GROUP = "investmentGroup";
    static final String BUDGET_FIELD = "budgetField";
    static final String AGENDA_ITEM_KEY = "agendaItemKey";
    private DashboardNavigation navigation;
    private LinearLayout agendaItems;
    private TextView agendaStatus, agendaRange, backgroundAgenda, backgroundFund, widgetRangePreference;
    private static final int[] AGENDA_RANGES = {7, 30, 365};
    private static final String[] AGENDA_RANGE_LABELS = {"未来 7 天", "未来 30 天", "未来一年"};
    private int agendaFilter = 1, agendaLimit = 30;
    private final Runnable pendingAgendaRender = this::renderAgenda;
    private final SharedPreferences.OnSharedPreferenceChangeListener agendaListener = (p, k) -> {
        navigation.removeCallbacks(pendingAgendaRender);
        navigation.post(pendingAgendaRender);
    };
    private long lastRefreshClick = 0L;
    private final Runnable pendingRender = this::render;
    private final SharedPreferences.OnSharedPreferenceChangeListener listener = (p, k) -> {
        navigation.removeCallbacks(pendingRender);
        navigation.post(pendingRender);
    };

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private int c(int id) { return getResources().getColor(id, getTheme()); }
    private TextView text(String s, int size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(s); view.setTextSize(size); view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return view;
    }
    private LinearLayout card(int color) {
        LinearLayout view = new LinearLayout(this);
        view.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(20)); bg.setColor(color);
        if (color == surfaceColor) bg.setStroke(dp(1), lineColor);
        view.setBackground(bg); view.setPadding(dp(16), dp(16), dp(16), dp(16));
        return view;
    }
    private void row(LinearLayout root, View child) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(12);
        root.addView(child, lp);
    }
    /** P1-06：autoSize 兜底（API 26+，minSdk 26 可用），大字体下不截断。 */
    private void autoSize(TextView v, int min, int max) {
        try { v.setAutoSizeTextTypeUniformWithConfiguration(min, max, 1, TypedValue.COMPLEX_UNIT_SP); }
        catch (Throwable ignored) {}
    }

    private void applyPalette() {
        night = Widget.isNight(this);
        pageColor = c(R.color.page_bg);
        surfaceColor = c(R.color.surface);
        textColor = c(R.color.ink_primary);
        mutedColor = c(R.color.ink_secondary);
        accentColor = c(R.color.brand_primary);
        lineColor = c(R.color.divider);
        tintColor = c(R.color.brand_tint);
    }

    @Override public void onCreate(Bundle state) {
        night = Widget.isNight(this);
        setTheme(night ? R.style.AppNight : R.style.AppLight);
        super.onCreate(state);
        applyPalette();
        lastNight = night;
        config = Widget.prefs(this);
        navigation = new DashboardNavigation(this, pageColor, surfaceColor, lineColor,
            accentColor, mutedColor, tintColor);
        setContentView(navigation);
        applyInsets(navigation);
        buildOverview(navigation.page(DashboardNavigation.OVERVIEW));
        buildBank(navigation.page(DashboardNavigation.BANK));
        buildFund(navigation.page(DashboardNavigation.FUND));
        buildAgenda(navigation.page(DashboardNavigation.AGENDA));
        buildPreferences(navigation.page(DashboardNavigation.SETTINGS));
        if (state == null) route(getIntent());
        if (state != null) {
            lastNight = state.getBoolean("lastNight", night);
            navigation.select(state.getInt("activePage"));
            navigation.restoreScroll(state.getIntArray("pageScroll"));
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
    }

    @Override protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        route(intent);
    }

    private void route(android.content.Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (OPEN_INVESTMENT.equals(action)) {
            navigation.select(DashboardNavigation.FUND);
            navigation.scrollToTop(DashboardNavigation.FUND);
            String group = intent.getStringExtra(INVESTMENT_GROUP);
            navigation.post(() -> editInvestmentBucket(group));
        } else if (OPEN_BUDGET.equals(action)) {
            navigation.select(DashboardNavigation.OVERVIEW);
            navigation.scrollToTop(DashboardNavigation.OVERVIEW);
            String field = intent.getStringExtra(BUDGET_FIELD);
            navigation.post(() -> editBudgetField(field == null ? "week" : field));
        } else if (OPEN_WIDGET_RANGE.equals(action)) {
            navigation.select(DashboardNavigation.SETTINGS);
            navigation.scrollToTop(DashboardNavigation.SETTINGS);
            int widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            navigation.post(() -> new WidgetEditor(this, true, widgetId).show());
        } else if (OPEN_AGENDA.equals(action) || OPEN_AGENDA_ITEM.equals(action)) {
            agendaFilter = AGENDA_RANGES.length - 1;
            agendaLimit = 30;
            navigation.select(DashboardNavigation.AGENDA);
            renderAgenda();
            if (OPEN_AGENDA_ITEM.equals(action)) {
                org.json.JSONObject item = ResearchAgenda.findEvent(this, intent.getStringExtra(AGENDA_ITEM_KEY));
                if (item != null) showAgendaDetails(item);
                else Toast.makeText(this, "日程已更新，请在列表中查看", Toast.LENGTH_SHORT).show();
            }
        } else navigation.select(DashboardNavigation.OVERVIEW);
    }

    private void showAgendaDetails(org.json.JSONObject item) {
        LocalDate date = LocalDate.parse(item.optString("date"));
        boolean deadline = "deadline".equals(item.optString("kind"));
        String time = item.optString("start");
        String day = date + (deadline ? " 截止" : time.isEmpty() ? " 全天" : " " + time);
        long days = AgendaRange.daysUntil(LocalDate.now(), date);
        new AlertDialog.Builder(this).setTitle(ResearchAgenda.title(item))
            .setMessage(day + "\n" + AgendaRange.countdown(days, deadline, item.optBoolean("done")))
            .setNegativeButton("关闭", null)
            .setPositiveButton("编辑", (dialog, button) -> AgendaEditor.show(this, item))
            .show();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putInt("activePage", navigation.selected());
        state.putBoolean("lastNight", lastNight);
        state.putIntArray("pageScroll", navigation.scrollPositions());
    }

    @Override public void onBackPressed() { goBack(); }

    private void goBack() {
        if (navigation.selected() != DashboardNavigation.OVERVIEW) navigation.select(DashboardNavigation.OVERVIEW);
        else finishAfterTransition();
    }

    private void heading(LinearLayout page, String title, String detail) {
        TextView label = text(title, 32, textColor, true);
        label.setLetterSpacing(-.025f);
        if (Build.VERSION.SDK_INT >= 28) label.setAccessibilityHeading(true);
        page.addView(label);
        if (!detail.isEmpty()) {
            TextView sub = text(detail, 13, mutedColor, false);
            sub.setPadding(0, dp(3), 0, dp(5));
            page.addView(sub);
        }
    }

    /** D5：BANK/FUND 是资产子页，顶部统一返回入口。 */
    private Button backToOverview(String label) {
        Button button = actionButton(label, false, () -> navigation.select(DashboardNavigation.OVERVIEW));
        button.setTextSize(13);
        button.setPadding(dp(4), dp(4), dp(12), dp(4));
        button.setLayoutParams(new LinearLayout.LayoutParams(-2, -2));
        return button;
    }

    /** 长列表空态三段式：图标标题 + 一句解释 + 动作按钮。 */
    private View emptyState(int icon, String title, String detail, String actionLabel, Runnable action) {
        LinearLayout box = card(tintColor);
        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        ImageView badge = new ImageView(this);
        badge.setImageDrawable(new DashboardNavigation.PageIcon(icon, accentColor, dp(22)));
        badge.setScaleType(ImageView.ScaleType.CENTER);
        badge.setBackground(ripple(surfaceColor, 11));
        head.addView(badge, new LinearLayout.LayoutParams(dp(38), dp(38)));
        TextView heading = text(title, 17, textColor, true);
        heading.setPadding(dp(10), 0, 0, 0);
        head.addView(heading, new LinearLayout.LayoutParams(0, -2, 1));
        box.addView(head);
        TextView body = text(detail, 13, mutedColor, false);
        body.setPadding(0, dp(8), 0, dp(4));
        box.addView(body);
        box.addView(actionButton(actionLabel, true, action));
        return box;
    }

    private TextView sectionTitle(String label) {
        TextView title = text(label, 17, textColor, true);
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        return title;
    }

    private TextView amount(int size, int color) {
        TextView value = text("—", size, color, true);
        value.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        value.setFontFeatureSettings("'tnum'");
        value.setMaxLines(1);
        value.setEllipsize(android.text.TextUtils.TruncateAt.END);
        autoSize(value, 13, size);
        return value;
    }

    private LinearLayout heroCard() {
        LinearLayout panel = card(0xff142746);
        GradientDrawable gradient = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
            night ? new int[]{0xff243F67, 0xff162743} : new int[]{0xff285897, 0xff152C53});
        gradient.setCornerRadius(dp(24));
        panel.setBackground(gradient);
        panel.setPadding(dp(18), dp(18), dp(18), dp(17));
        return panel;
    }

    private void buildOverview(LinearLayout page) {
        heading(page, "我的资产", "");
        LinearLayout hero = heroCard();
        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.addView(text("账户总资产（元）", 14, HERO_SECONDARY, true),
            new LinearLayout.LayoutParams(0, -2, 1));
        Button overviewRefresh = actionButton("刷新", false, this::onRefresh);
        overviewRefresh.setTextColor(HERO_TEXT);
        overviewRefresh.setMinWidth(dp(56));
        overviewRefresh.setMinHeight(dp(48));
        overviewRefresh.setBackground(new InsetDrawable(ripple(0x26FFFFFF, 12), 0, dp(5), 0, dp(5)));
        header.addView(overviewRefresh, new LinearLayout.LayoutParams(-2, -2));
        hero.addView(header);
        overall = amount(45, HERO_TEXT);
        hero.addView(overall);
        overviewStamp = text("", 12, HERO_SECONDARY, false);
        overviewStamp.setPadding(0, dp(4), 0, dp(3));
        hero.addView(overviewStamp);
        LinearLayout balances = new LinearLayout(this);
        overviewFund = heroColumn(balances, "天天基金");
        overviewBanks = heroColumn(balances, "中行与建行");
        row(hero, balances);
        row(page, hero);

        LinearLayout shortcuts = new LinearLayout(this);
        Button bankShortcut = actionButton("银行卡", false, () -> navigation.select(DashboardNavigation.BANK));
        Button fundShortcut = actionButton("基金明细", false, () -> navigation.select(DashboardNavigation.FUND));
        LinearLayout.LayoutParams leftShortcut = new LinearLayout.LayoutParams(0, -2, 1);
        leftShortcut.rightMargin = dp(10);
        shortcuts.addView(bankShortcut, leftShortcut);
        shortcuts.addView(fundShortcut, new LinearLayout.LayoutParams(0, -2, 1));
        row(page, shortcuts);

        LinearLayout budget = card(surfaceColor);
        budget.addView(sectionTitle("日预算"));
        budgetWeekRow = menuRow(budget, "每周 / 每月预算", "400 / 1,600 元", this::editBudget);
        budgetIncomeRow = menuRow(budget, "本月收入", "未填写 · 点击录入", () -> editBudgetField("income"));
        budgetOverspendRow = menuRow(budget, "本月超支", "未填写 · 点击录入", () -> editBudgetField("overspend"));
        budgetRemain = text("", 12, mutedColor, false);
        budgetRemain.setPadding(0, dp(8), 0, 0);
        budget.addView(budgetRemain);
        row(page, budget);

        LinearLayout savings = card(surfaceColor);
        savings.addView(sectionTitle("本月攒下"));
        savedAmount = amount(29, accentColor);
        savings.addView(savedAmount);
        savingsBar = progressLine(accentColor);
        savings.addView(savingsBar, new LinearLayout.LayoutParams(-1, dp(8)));
        savingsDetail = text("", 13, mutedColor, false);
        row(savings, savingsDetail);
        goal = actionButton("月目标", false, this::editGoal);
        row(savings, goal);
        baseline = actionButton("上月末总资产", false, this::editBaseline);
        savings.addView(baseline);
        row(page, savings);
    }

    private LinearLayout column(LinearLayout parent) {
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setPadding(0, 0, dp(8), 0);
        parent.addView(column, new LinearLayout.LayoutParams(0, -2, 1));
        return column;
    }

    private TextView heroColumn(LinearLayout parent, String title) {
        LinearLayout col = column(parent);
        col.addView(text(title, 12, HERO_SECONDARY, false));
        TextView value = amount(21, 0xffFFFFFF);
        col.addView(value);
        return value;
    }

    private TextView flowColumn(LinearLayout col, String title, int color) {
        col.addView(text(title, 13, mutedColor, true));
        TextView value = amount(25, color);
        col.addView(value);
        return value;
    }

    private ProgressBar progressLine(int color) {
        ProgressBar bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        bar.setProgressTintList(ColorStateList.valueOf(color));
        bar.setProgressBackgroundTintList(ColorStateList.valueOf(lineColor));
        bar.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        return bar;
    }

    private void buildBank(LinearLayout page) {
        page.addView(backToOverview("‹ 返回资产"));
        heading(page, "银行卡", "账户余额与短信同步");
        LinearLayout hero = heroCard();
        hero.addView(text("已录入银行卡余额（元）", 14, HERO_SECONDARY, false));
        bankTotalAmount = amount(37, 0xffFFFFFF);
        hero.addView(bankTotalAmount);
        hero.addView(text("基金与全部已录入卡合计", 12, HERO_SECONDARY, false));
        combinedTotal = amount(20, 0xffFFFFFF);
        hero.addView(combinedTotal);
        row(page, hero);

        LinearLayout accounts = card(surfaceColor);
        accounts.addView(sectionTitle("已录入账户"));
        bankAccounts = new LinearLayout(this);
        bankAccounts.setOrientation(LinearLayout.VERTICAL);
        row(accounts, bankAccounts);
        menuRow(accounts, "手动校准余额", "核对银行卡尾号和最新余额", () -> manualBank(null));
        row(page, accounts);

        LinearLayout management = card(surfaceColor);
        management.addView(sectionTitle("短信与权限"));
        menuRow(management, "银行卡短信", "补录短信、自动更新与权限", this::bankOptions);
        row(page, management);

        LinearLayout diagnostics = card(surfaceColor);
        diagnostics.addView(sectionTitle("同步诊断"));
        bankSummary = text("", 13, textColor, false);
        bankDiag = text("", 12, mutedColor, false);
        row(diagnostics, bankSummary);
        row(diagnostics, bankDiag);
        row(page, diagnostics);
    }

    private void buildFund(LinearLayout page) {
        page.addView(backToOverview("‹ 返回资产"));
        heading(page, "基金", "天天基金快照与收益");
        LinearLayout hero = heroCard();
        hero.addView(text("天天基金总资产（元）", 14, HERO_SECONDARY, false));
        total = amount(39, 0xffFFFFFF);
        hero.addView(total);
        timestamp = text("", 12, HERO_SECONDARY, false);
        hero.addView(timestamp);
        row(page, hero);

        LinearLayout sync = card(surfaceColor);
        sync.addView(sectionTitle("同步状态"));
        statusText = text("", 15, textColor, true);
        statusSub = text("", 12, mutedColor, false);
        statusSub.setPadding(0, dp(4), 0, 0);
        row(sync, statusText);
        sync.addView(statusSub);
        statusProgress = new ProgressBar(this, null, android.R.attr.progressBarStyleSmall);
        statusProgress.setIndeterminate(true);
        sync.addView(statusProgress, new LinearLayout.LayoutParams(dp(24), dp(24)));
        refresh = actionButton("刷新基金", true, this::onRefresh);
        row(sync, refresh);
        menuRow(sync, "连接设置", null, this::setup);
        row(page, sync);

        LinearLayout buckets = card(surfaceColor);
        buckets.addView(sectionTitle("投资分组"));
        investmentGrowth = menuRow(buckets, "进取定投", "", () -> onInvestmentRow(FundGroups.GROWTH));
        investmentStable = menuRow(buckets, "稳健理财", "", () -> onInvestmentRow(FundGroups.STABLE));
        menuRow(buckets, "全部基金分组", "逐只看当前归属，点击切换", this::editFundGroups);
        buckets.addView(text("金额来自同步快照里的逐只基金持仓（holding_list），按名称自动归类，可逐只改写。分组只是分类，不重复计入总资产；昨天没有记录时不显示日变化。", 12, mutedColor, false));
        row(page, buckets);

        LinearLayout movement = card(surfaceColor);
        movement.addView(sectionTitle("收益与变动"));
        LinearLayout columns = new LinearLayout(this);
        daily = flowColumn(column(columns), "今日收益", textColor);
        monthly = flowColumn(column(columns), "本月资产变动", textColor);
        row(movement, columns);
        row(page, movement);

        LinearLayout catalog = card(surfaceColor);
        catalog.addView(sectionTitle("基金账户明细"));
        for (int i = 1; i < Metrics.KEYS.length; i++) {
            if (i == 3 || i == 4 || i == 19) continue;
            LinearLayout item = new LinearLayout(this);
            item.setGravity(Gravity.CENTER_VERTICAL);
            item.setPadding(0, dp(10), 0, dp(10));
            TextView label = text(Metrics.LABELS[i], 13, mutedColor, false);
            item.addView(label, new LinearLayout.LayoutParams(0, -2, 1));
            TextView value = text("—", 14, textColor, true);
            value.setGravity(Gravity.END);
            value.setMaxLines(2);
            item.addView(value, new LinearLayout.LayoutParams(0, -2, 1));
            extra[i] = value;
            divider(catalog);
            catalog.addView(item);
        }
        row(page, catalog);
    }

    private void buildAgenda(LinearLayout page) {
        TextView title = text("日程", 29, textColor, true);
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        page.addView(title);
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        agendaRange = actionButton("未来 30 天", false, this::chooseAgendaRange);
        toolbar.addView(agendaRange, new LinearLayout.LayoutParams(0, -2, 1));
        Button add = actionButton("＋ 新增", true, () -> AgendaEditor.create(this));
        Button sync = actionButton("同步", false, this::syncAgenda);
        for (Button action : new Button[]{add, sync}) {
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, -2);
            params.leftMargin = dp(8);
            toolbar.addView(action, params);
        }
        row(page, toolbar);
        agendaStatus = text("", 12, mutedColor, false);
        agendaStatus.setPadding(dp(4), dp(6), dp(4), dp(2));
        page.addView(agendaStatus, new LinearLayout.LayoutParams(-1, -2));
        agendaItems = new LinearLayout(this);
        agendaItems.setOrientation(LinearLayout.VERTICAL);
        page.addView(agendaItems);
    }

    void syncAgenda() {
        if (ResearchAgenda.store(this).getString("url", "").isEmpty()) agendaConnection();
        else {
            AgendaSync.request(this, false);
            AssetSync.request(this, false);
        }
    }

    private void chooseAgendaRange() {
        new AlertDialog.Builder(this).setTitle("显示范围")
            .setSingleChoiceItems(AGENDA_RANGE_LABELS, agendaFilter, (dialog, index) -> {
                agendaFilter = index;
                agendaLimit = 30;
                renderAgenda();
                dialog.dismiss();
            }).setNegativeButton("取消", null).show();
    }

    private void renderAgenda() {
        SharedPreferences prefs = ResearchAgenda.store(this);
        long last = prefs.getLong("lastSuccess", 0L);
        boolean connected = !prefs.getString("url", "").isEmpty();
        String status = connected ? prefs.getString("status", "等待同步") : "请连接科研工作台";
        boolean synced = Metrics.TXT_SUCCESS.equals(status);
        if (synced && prefs.contains("editable"))
            status += prefs.getBoolean("editable", false) ? " · 可编辑" : " · 仅查看";
        String time = last == 0 ? "" : (synced ? " · " : " · 上次成功 ") + java.time.Instant.ofEpochMilli(last)
            .atZone(Widget.ZONE).format(java.time.format.DateTimeFormatter.ofPattern("MM-dd HH:mm"));
        agendaStatus.setText(status + time);
        int interval = prefs.getInt("periodMinutes", 30);
        String intervalLabel = interval == 0 ? "已关闭，可手动同步" : "约每 " + interval + " 分钟";
        backgroundAgenda.setText(intervalLabel + " · " + status + time);

        java.util.List<org.json.JSONObject> events = ResearchAgenda.inRange(this, AGENDA_RANGES[agendaFilter], true);
        agendaRange.setText(AGENDA_RANGE_LABELS[agendaFilter] + " · " + events.size() + " 项");
        agendaItems.removeAllViews();
        events.sort(java.util.Comparator.comparing((org.json.JSONObject event) -> event.optString("date"))
            .thenComparingInt(event -> event.optBoolean("done") ? 2 : "high".equals(event.optString("priority")) ? 0 : 1)
            .thenComparing(event -> event.optString("start").isEmpty() ? "99:99" : event.optString("start")));
        int end = Math.min(agendaLimit, events.size());
        String dateHeading = "";
        for (int i = 0; i < end; i++) {
            org.json.JSONObject event = events.get(i);
            String date = event.optString("date");
            if (!date.equals(dateHeading)) {
                dateHeading = date;
                String dayLabel = ResearchAgenda.today().equals(date) ? "今天" : date.replace("-", "/");
                TextView group = text(dayLabel, 14, mutedColor, true);
                group.setPadding(dp(4), dp(12), 0, dp(3));
                agendaItems.addView(group);
            }
            String priority = ResearchAgenda.priority(event);
            boolean urgent = "逾期".equals(priority) || "重要".equals(priority);
            LinearLayout entry = new LinearLayout(this);
            entry.setGravity(Gravity.CENTER_VERTICAL);
            entry.setPadding(dp(14), dp(12), dp(14), dp(12));
            entry.setMinimumHeight(dp(76));
            entry.setBackground(ripple(surfaceColor, 18));
            String eventTime = event.optString("start");
            String timeLabel = eventTime.isEmpty() ? ("deadline".equals(event.optString("kind")) ? "截止" : "全天") : eventTime;
            TextView when = text(timeLabel, 13, mutedColor, true);
            entry.addView(when, new LinearLayout.LayoutParams(dp(58), -2));
            LinearLayout detail = new LinearLayout(this);
            detail.setOrientation(LinearLayout.VERTICAL);
            TextView name = text(ResearchAgenda.title(event), 16, textColor, true);
            name.setMaxLines(2);
            name.setEllipsize(android.text.TextUtils.TruncateAt.END);
            detail.addView(name);
            if (!priority.isEmpty()) {
                TextView flag = text(priority, 12,
                    urgent ? Widget.semanticColor(this, night, Widget.SEM_UP) : mutedColor, false);
                flag.setPadding(0, dp(4), 0, 0);
                detail.addView(flag);
            }
            entry.addView(detail, new LinearLayout.LayoutParams(0, -2, 1));
            TextView arrow = text("›", 22, mutedColor, false);
            arrow.setPadding(dp(8), 0, 0, 0);
            entry.addView(arrow);
            entry.setOnClickListener(view -> AgendaEditor.show(this, event));
            entry.setFocusable(true);
            entry.setContentDescription(ResearchAgenda.date(event) + "，" + ResearchAgenda.title(event) + "，点击修改日程");
            LinearLayout.LayoutParams entryParams = new LinearLayout.LayoutParams(-1, -2);
            entryParams.topMargin = dp(7);
            agendaItems.addView(entry, entryParams);
        }
        if (events.isEmpty()) {
            boolean hasSnapshot = last > 0;
            row(agendaItems, emptyState(DashboardNavigation.AGENDA,
                hasSnapshot ? "此范围暂无安排" : "还没有科研日程",
                hasSnapshot ? "换一个时间范围，或新增一条安排。" : ResearchAgenda.emptyMessage(this),
                hasSnapshot ? "＋ 新增日程" : connected ? "同步日程" : "连接科研工作台",
                hasSnapshot ? () -> AgendaEditor.create(this) : this::syncAgenda));
        } else if (end < events.size()) {
            row(agendaItems, actionButton("查看更多日程", false, () -> {
                agendaLimit += 30;
                renderAgenda();
            }));
        }
    }

    private void agendaInterval() {
        SharedPreferences prefs = ResearchAgenda.store(this);
        int[] options = {0, 30, 60, 120};
        String[] labels = {"关闭自动同步", "约每 30 分钟", "约每 60 分钟", "约每 120 分钟"};
        int selected = 1;
        for (int i = 0; i < options.length; i++) {
            if (options[i] == prefs.getInt("periodMinutes", 30)) selected = i;
        }
        new AlertDialog.Builder(this).setTitle("科研日程后台同步")
            .setSingleChoiceItems(labels, selected, (dialog, index) -> {
                prefs.edit().putInt("periodMinutes", options[index]).apply();
                AgendaSync.configure(this);
                dialog.dismiss();
            }).setNegativeButton("取消", null).show();
    }

    void agendaConnection() {
        if (WorkbenchConnection.active(this)) { workbenchConnection(); return; }
        SharedPreferences prefs = ResearchAgenda.store(this);
        LinearLayout panel = optionsPanel();
        EditText addressField = new EditText(this);
        addressField.setSingleLine();
        addressField.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        addressField.setHint("HTTPS 日程同步地址");
        addressField.setText(prefs.getString("url", ""));
        panel.addView(addressField);
        EditText passwordField = new EditText(this);
        passwordField.setSingleLine();
        passwordField.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        passwordField.setHint("日程只读密码");
        panel.addView(passwordField);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("科研日程连接")
            .setView(panel).setNegativeButton("取消", null).setPositiveButton("保存并同步", null).create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String address;
            try {
                java.net.URI input = new java.net.URI(addressField.getText().toString().trim());
                String path = input.getPath();
                if (!"https".equalsIgnoreCase(input.getScheme()) || input.getHost() == null
                        || input.getUserInfo() != null || input.getQuery() != null || input.getFragment() != null
                        || !(path.isEmpty() || "/".equals(path) || "/agenda.json".equals(path))) {
                    throw new IllegalArgumentException();
                }
                address = new java.net.URI("https", null, input.getHost(), input.getPort(), "/agenda.json", null, null).toString();
            } catch (Exception e) {
                addressField.setError("请输入原科研日程的 HTTPS 地址");
                return;
            }
            String oldAddress = prefs.getString("url", "");
            String oldPassword = prefs.getString("password", "");
            String password = passwordField.getText().toString().trim();
            if (password.isEmpty() && address.equals(oldAddress)) password = oldPassword;
            if (password.isEmpty()) {
                passwordField.setError("请输入日程只读密码");
                return;
            }
            SharedPreferences.Editor edit = prefs.edit().putString("url", address).putString("password", password);
            if (!address.equals(oldAddress) || !password.equals(oldPassword)) {
                edit.remove("events").remove("firstDay").remove("lastDay").remove("lastSuccess").remove("editable");
            }
            edit.apply();
            AgendaSync.configure(this);
            AgendaSync.request(this, true);
            AssetSync.configure(this);
            AssetSync.request(this, false);
            Widget.render(this);
            dialog.dismiss();
        });
    }

    private void buildPreferences(LinearLayout page) {
        heading(page, "控制", "");

        LinearLayout widget = card(surfaceColor);
        widget.addView(sectionTitle("桌面小组件"));
        multiplierPreference = menuRow(widget, "狐假虎威", "", this::amountMultiplier);
        divider(widget);
        assetTrendPreference = menuRow(widget, "总资产走势", "", this::editAssetTrend);
        divider(widget);
        widgetRangePreference = menuRow(widget, "日程显示", "", this::editWidgetRange);
        divider(widget);
        displayPreference = menuRow(widget, "主题与显示", "", this::displayOptions);
        row(page, widget);

        LinearLayout sync = card(surfaceColor);
        sync.addView(sectionTitle("数据同步"));
        backgroundFund = menuRow(sync, "天天基金", "", () -> syncOptions(true));
        divider(sync);
        backgroundAgenda = menuRow(sync, "科研日程", "", () -> syncOptions(false));
        divider(sync);
        smsPreference = menuRow(sync, "银行卡短信", "", this::bankOptions);
        row(page, sync);

        LinearLayout archive = card(surfaceColor);
        archive.addView(sectionTitle("电脑资产主档"));
        workbenchPreference = menuRow(archive, "科研工作台连接", "", this::workbenchConnection);
        divider(archive);
        assetSyncPreference = menuRow(archive, "资产自动同步", "", this::assetSyncOptions);
        divider(archive);
        menuRow(archive, "导出手机资产历史", "每日金额和银行卡余额", () -> chooseArchiveFile(true));
        divider(archive);
        menuRow(archive, "导入电脑历史缓存", "用于总资产走势和前一日对比", () -> chooseArchiveFile(false));
        row(page, archive);

        LinearLayout advanced = card(surfaceColor);
        menuRow(advanced, "手机日程编辑密码", null, () -> AgendaEditor.permission(this, null));
        divider(advanced);
        menuRow(advanced, "Android 系统权限", null, this::openSystemPermissions);
        addDisclosure(page, "高级设置", advanced);
    }

    private void assetSyncOptions() {
        if (WorkbenchConnection.active(this)) {
            AssetSync.request(this, true);
            return;
        }
        if (ResearchAgenda.store(this).getString("url", "").isEmpty()) {
            agendaConnection();
            return;
        }
        if (!AssetSync.enabled(this)) { pairAssets(); return; }
        Runnable[] actions = {() -> AssetSync.request(this, true), this::pairAssets, () -> AssetSync.disable(this)};
        new AlertDialog.Builder(this).setTitle("资产自动同步")
            .setItems(new String[]{"立即同步", "重新配对", "停用自动同步"}, (dialog, index) -> actions[index].run())
            .setNegativeButton("返回", null).show();
    }

    private void workbenchConnection() {
        LinearLayout panel = optionsPanel();
        panel.addView(text("从电脑「科研工作台 → 设置 → 资产与日程同步」复制地址和同步密码。", 14, mutedColor, false));
        EditText address = new EditText(this);
        address.setSingleLine(true);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setHint("工作台 HTTPS 地址");
        address.setText(WorkbenchConnection.addressHint(this));
        row(panel, address);
        EditText password = new EditText(this);
        password.setSingleLine(true);
        password.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        password.setHint("工作台同步密码");
        row(panel, password);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("科研工作台连接").setView(panel)
            .setNegativeButton("取消", null).setPositiveButton("连接并同步", null).create();
        if (dialog.getWindow() != null) dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String origin;
            try { origin = WorkbenchConnection.normalize(address.getText().toString()); }
            catch (Exception invalid) { address.setError("请输入工作台 HTTPS 地址"); return; }
            String code = password.getText().toString().trim();
            if (!AssetSync.validPair(code)) { password.setError("请粘贴完整的工作台同步密码"); return; }
            try {
                WorkbenchConnection.pair(this, origin, code);
                dialog.dismiss();
            } catch (Exception failure) {
                password.setError("暂时无法保存连接，请重试");
            }
        });
    }

    private void pairAssets() {
        LinearLayout panel = optionsPanel();
        panel.addView(text("在电脑的「手机同步控制台」点「资产同步配对码」，把配对码填到这里。", 14, mutedColor, false));
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD
            | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        input.setHint("资产同步配对码");
        panel.addView(input);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("配对电脑").setView(panel)
            .setNegativeButton("取消", null).setPositiveButton("配对并同步", null).create();
        if (dialog.getWindow() != null) dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String code = input.getText().toString().trim();
            if (!AssetSync.validPair(code)) { input.setError("请复制电脑上的完整配对码"); return; }
            try {
                AssetSync.pair(this, code);
                dialog.dismiss();
            } catch (Exception failure) {
                input.setError("手机暂时无法保存配对码，请重试");
            }
        });
    }

    private void chooseArchiveFile(boolean export) {
        android.content.Intent intent = new android.content.Intent(
            export ? android.content.Intent.ACTION_CREATE_DOCUMENT : android.content.Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(android.content.Intent.CATEGORY_OPENABLE);
        intent.setType(export ? "application/json" : "*/*");
        if (export) intent.putExtra(android.content.Intent.EXTRA_TITLE,
            "手机资产历史-" + AssetHistory.today(System.currentTimeMillis()) + ".json");
        startActivityForResult(intent, export ? EXPORT_ASSET_HISTORY : IMPORT_ASSET_CACHE);
    }

    @Override protected void onActivityResult(int request, int result, android.content.Intent data) {
        super.onActivityResult(request, result, data);
        if (result != RESULT_OK || data == null || data.getData() == null
                || (request != EXPORT_ASSET_HISTORY && request != IMPORT_ASSET_CACHE)) return;
        android.net.Uri uri = data.getData();
        android.content.Context context = getApplicationContext();
        new Thread(() -> {
            String message;
            try {
                if (request == EXPORT_ASSET_HISTORY) {
                    byte[] bytes = ArchiveHistory.exportPhone(context);
                    try (java.io.OutputStream out = context.getContentResolver().openOutputStream(uri, "wt")) {
                        if (out == null) throw new java.io.IOException("Cannot open archive");
                        out.write(bytes);
                    }
                    message = "已导出手机资产历史";
                } else {
                    try (java.io.InputStream in = context.getContentResolver().openInputStream(uri)) {
                        if (in == null) throw new java.io.IOException("Cannot read archive");
                        int count = ArchiveHistory.importCache(context, in);
                        message = count == 0 ? "电脑主档暂无可导入的金额" : "已导入 " + count + " 项历史金额";
                    }
                    Widget.render(context);
                }
            } catch (Exception e) {
                message = request == EXPORT_ASSET_HISTORY ? "导出失败，请重试" : "无法导入，请选择电脑主档生成的缓存文件";
            }
            String notice = message;
            runOnUiThread(() -> Toast.makeText(context, notice, Toast.LENGTH_LONG).show());
        }, "asset-history-transfer").start();
    }

    private void syncOptions(boolean fund) {
        String title = fund ? "天天基金" : "科研日程";
        Runnable[] actions = {
            fund ? this::onRefresh : this::syncAgenda,
            fund ? () -> chooseMinutes("天天基金自动同步", "fundPeriodMinutes", 60, new int[]{0, 30, 60, 120},
                () -> Widget.ensurePeriodic(this)) : this::agendaInterval,
            fund ? this::setup : this::agendaConnection
        };
        new AlertDialog.Builder(this).setTitle(title)
            .setItems(new String[]{"立即同步", "自动同步频率", "连接设置"}, (dialog, index) -> actions[index].run())
            .setNegativeButton("关闭", null).show();
    }

    private void addDisclosure(LinearLayout parent, String label, LinearLayout content) {
        content.setVisibility(View.GONE);
        Button toggle = actionButton(label + "  ▾", false, null);
        toggle.setOnClickListener(view -> {
            boolean expanded = content.getVisibility() == View.VISIBLE;
            content.setVisibility(expanded ? View.GONE : View.VISIBLE);
            toggle.setText(label + (expanded ? "  ▾" : "  ▴"));
        });
        row(parent, toggle);
        row(parent, content);
    }

    private void divider(LinearLayout parent) {
        View line = new View(this);
        line.setBackgroundColor(lineColor);
        parent.addView(line, new LinearLayout.LayoutParams(-1, dp(1)));
    }

    private TextView menuRow(LinearLayout parent, String title, String detail, Runnable action) {
        return menuRow(parent, title, detail, -1, action);
    }

    private TextView menuRow(LinearLayout parent, String title, String detail, int icon, Runnable action) {
        LinearLayout item = new LinearLayout(this);
        item.setGravity(Gravity.CENTER_VERTICAL);
        item.setMinimumHeight(dp(icon < 0 ? 48 : 64));
        item.setPadding(dp(4), dp(12), dp(4), dp(12));
        if (icon >= 0) {
            ImageView badge = new ImageView(this);
            badge.setImageDrawable(new DashboardNavigation.PageIcon(icon, accentColor, dp(21)));
            badge.setScaleType(ImageView.ScaleType.CENTER);
            badge.setBackground(ripple(icon == DashboardNavigation.AGENDA ? surfaceColor : tintColor, 12));
            badge.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            LinearLayout.LayoutParams badgeParams = new LinearLayout.LayoutParams(dp(40), dp(40));
            badgeParams.rightMargin = dp(12);
            item.addView(badge, badgeParams);
        }
        LinearLayout labels = new LinearLayout(this);
        labels.setOrientation(LinearLayout.VERTICAL);
        labels.addView(text(title, icon < 0 ? 14 : 16, textColor, true));
        TextView sub = null;
        if (detail != null) {
            sub = text(detail, 12, mutedColor, false);
            sub.setPadding(0, dp(3), 0, 0);
            labels.addView(sub);
        }
        item.addView(labels, new LinearLayout.LayoutParams(0, -2, 1));
        TextView arrow = text("›", 22, accentColor, false);
        arrow.setPadding(dp(8), 0, 0, 0);
        arrow.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        item.addView(arrow);
        item.setFocusable(true);
        item.setBackground(ripple(android.graphics.Color.TRANSPARENT, 12));
        item.setOnClickListener(v -> action.run());
        parent.addView(item, new LinearLayout.LayoutParams(-1, -2));
        return sub;
    }

    private RippleDrawable ripple(int background, int radius) {
        GradientDrawable fill = new GradientDrawable();
        fill.setColor(background);
        fill.setCornerRadius(dp(radius));
        GradientDrawable mask = new GradientDrawable();
        mask.setColor(android.graphics.Color.WHITE);
        mask.setCornerRadius(dp(radius));
        return new RippleDrawable(ColorStateList.valueOf((accentColor & 0x00ffffff) | 0x24000000), fill, mask);
    }

    private Button actionButton(String label, boolean primary, Runnable command) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(label);
        button.setTextSize(14);
        button.setMinHeight(dp(48));
        button.setTextColor(primary ? c(night ? R.color.on_primary : R.color.surface) : accentColor);
        button.setBackground(ripple(primary ? accentColor : tintColor, 13));
        button.setPadding(dp(12), dp(8), dp(12), dp(8));
        if (command != null) button.setOnClickListener(v -> command.run());
        button.setLayoutParams(new LinearLayout.LayoutParams(-1, -2));
        return button;
    }

    private void applyInsets(LinearLayout root) {
        View decor = getWindow().getDecorView();
        decor.setOnApplyWindowInsetsListener((v, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                root.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            }
            root.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        decor.post(decor::requestApplyInsets);
    }

    @Override protected void onStart() {
        super.onStart();
        // D3：系统主题切换后立即重绘小组件动态涨跌字色，不等 30 分钟系统更新。
        boolean currentNight = Widget.isNight(this);
        if (currentNight != lastNight) {
            lastNight = currentNight;
            applyPalette();
            Widget.render(this);
        }
        config.registerOnSharedPreferenceChangeListener(listener);
        listenersRegistered = true;
        ResearchAgenda.store(this).registerOnSharedPreferenceChangeListener(agendaListener);
        AgendaSync.configure(this);
        AssetSync.configure(this);
        renderAgenda();
        Metrics.migrate(config);
        Widget.recoverStaleSyncing(this);                 // 重启兜底（与 Widget.render 同源）
        render();
        if (config.contains("url")) Widget.ensurePeriodic(this);
        SmsScanJob.migrate(config);
        SmsScanJob.configure(this);
        SmsScanJob.catchUpNow(this);
    }
    @Override protected void onStop() {
        if (listenersRegistered) config.unregisterOnSharedPreferenceChangeListener(listener);
        listenersRegistered = false;
        ResearchAgenda.store(this).unregisterOnSharedPreferenceChangeListener(agendaListener);
        navigation.removeCallbacks(pendingAgendaRender);
        navigation.removeCallbacks(pendingRender);
        super.onStop();
    }

    /**
     * P0-03 逐字段隔离 + 四态渲染：本方法纯只读，绝不写任何 SharedPreferences
     * （否则会触发 OnSharedPreferenceChangeListener → render() 递归死循环）。
     * 单项取值失败互不影响；状态文案由 Metrics.uiStatus 与 Widget 同源派生。
     */
    private void render() {
        Metrics.UiStatus st = Metrics.uiStatus(config);
        org.json.JSONObject snapshot = new org.json.JSONObject();
        try { snapshot = new org.json.JSONObject(config.getString("snapshot", "")); }
        catch (Exception ignored) {}

        // 逐项独立取值（P0-03）：单个 null / 坏字段只让该项降级，不影响其它 18 项
        String assets = st.configured ? Metrics.safeValue(snapshot, 0) : "—";
        String day    = st.configured ? Metrics.safeValue(snapshot, 4) : Metrics.TXT_NO_DATA;
        String month  = st.configured ? Metrics.safeValue(snapshot, 3) : Metrics.TXT_NO_DATA;
        for (int i = 1; i < extra.length; i++) {
            if (extra[i] != null)
                extra[i].setText(st.configured ? Metrics.safeValue(snapshot, i) : Metrics.TXT_NO_DATA);
        }
        String fundAssets = assets.replace(" 元", "");
        total.setText(fundAssets);
        overviewFund.setText(fundAssets);
        overviewStamp.setText(st.stamp.isEmpty() ? "等待基金快照" : "基金采集于 " + st.stamp);
        refreshPreferenceSummaries();
        refreshInvestment();

        daily.setText(day);       daily.setTextColor(Widget.valueColor(4, day, night));
        monthly.setText(month);   monthly.setTextColor(Widget.valueColor(3, month, night));

        String stamp = st.stamp.isEmpty() ? "" : "采集时间 " + st.stamp + "（北京时间）";
        timestamp.setText(stamp);
        timestamp.setVisibility(stamp.isEmpty() ? View.GONE : View.VISIBLE);
        statusSub.setVisibility(st.pageSub.isEmpty() ? View.GONE : View.VISIBLE);
        renderSavings(snapshot, st.configured);

        renderBank(snapshot);
        // 本周预算卡片：剩余直接取中行余额，收入与超支来自手填
        refreshBudget();

        // 置顶状态 / 异常条：归因文案 + 保留上次数据 + 恢复动作
        statusText.setText(st.pageMain);
        statusSub.setText(st.pageSub);

        statusProgress.setVisibility(st.syncing ? View.VISIBLE : View.GONE);
        refresh.setEnabled(!st.syncing);
        refresh.setText(st.syncing ? Metrics.TXT_SYNCING : st.action == Metrics.ACTION_SETUP ? "检查基金连接"
            : Metrics.ST_FAILED.equals(st.state) ? Metrics.TXT_RETRY : "刷新基金");
    }

    private void withoutListener(Runnable action) {
        boolean registered = listenersRegistered;
        if (registered) config.unregisterOnSharedPreferenceChangeListener(listener);
        try { action.run(); }
        finally { if (registered) config.registerOnSharedPreferenceChangeListener(listener); }
    }

    /** R6：写偏好期间暂时摘掉 listener，写完后只手动 render 一次。 */
    private void applyWithoutDoubleRender(SharedPreferences.Editor editor) {
        boolean registered = listenersRegistered;
        if (registered) config.unregisterOnSharedPreferenceChangeListener(listener);
        editor.apply();
        if (registered) config.registerOnSharedPreferenceChangeListener(listener);
        refreshUiOnce();
    }

    private void refreshUiOnce() {
        navigation.removeCallbacks(pendingRender);
        render();
    }

    /** P1-04：连点节流 500ms、SYNCING 忽略、≤200ms 立即视觉反馈。 */
    private void onRefresh() {
        long now = SystemClock.elapsedRealtime();
        if (now - lastRefreshClick < 500L) return;
        if (Metrics.ST_SYNCING.equals(config.getString("syncState", ""))) return;
        lastRefreshClick = now;
        Metrics.UiStatus status = Metrics.uiStatus(config);
        if (!status.configured || status.action == Metrics.ACTION_SETUP) { setup(); return; }
        withoutListener(() -> Widget.beginSync(this));
        Widget.render(this);
        refreshUiOnce();          // R6：只保留一次 UI 渲染，避免与 listener 双重触发
        Widget.schedule(this);
    }

    private void renderSavings(org.json.JSONObject snapshot, boolean configured) {
        SavingsProgress progress = new SavingsProgress(
            configured ? BankMetrics.monthSaving(this, snapshot) : null, Widget.savingGoal(this));
        goal.setText("月目标 " + AssetMath.fmtInt(progress.goal) + " 元");
        baseline.setText(baselineLabel());
        savingsBar.setVisibility(progress.saved == null ? View.GONE : View.VISIBLE);
        if (progress.saved == null) {
            savedAmount.setText("—");
            savedAmount.setTextColor(mutedColor);
            savingsDetail.setText(!configured || AssetMath.num(BankMetrics.fundRaw(snapshot)) == null
                ? "同步天天基金后查看进度" : "设置上月末总资产后查看进度");
            return;
        }
        BigDecimal remaining = progress.goal.subtract(progress.saved);
        int color = progress.saved.signum() < 0
            ? Widget.semanticColor(this, night, Widget.SEM_DOWN) : accentColor;
        savedAmount.setText(AssetMath.signed(progress.saved) + " 元");
        savedAmount.setTextColor(color);
        savingsBar.setProgressTintList(ColorStateList.valueOf(color));
        savingsBar.setProgress(Math.round(progress.fraction() * 1000));
        String result = remaining.signum() > 0 ? "还差 " + AssetMath.fmt(remaining) + " 元"
            : remaining.signum() == 0 ? "已达成目标" : "超出目标 " + AssetMath.fmt(remaining.abs()) + " 元";
        savingsBar.setContentDescription("本月攒钱进度 " + progress.percent());
        savingsDetail.setText(progress.percent() + "  ·  " + result);
    }

    /** 本月攒钱目标：存在手机端 prefs，改完立刻重绘小组件（不需要等同步）。 */
    private void editGoal() {
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_NUMBER);
        input.setText(String.valueOf(Widget.savingGoal(this)));
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(22), 0, dp(22), 0);
        box.addView(input);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("本月攒钱目标（元）")
            .setView(box).setNegativeButton("取消", null).setPositiveButton("保存", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            int value;
            try {
                value = Integer.parseInt(input.getText().toString().trim());
            } catch (NumberFormatException e) {
                input.setError("请输入有效的整数金额");
                return;
            }
            if (value <= 0) {
                input.setError("目标请输入大于 0 的整数金额");
                return;
            }
            applyWithoutDoubleRender(config.edit().putInt("savingGoal", value));
            Widget.render(this);
            dialog.dismiss();
        });
    }

    private org.json.JSONObject readSnapshot() {
        try { return new org.json.JSONObject(config.getString("snapshot", "")); }
        catch (Exception e) { return new org.json.JSONObject(); }
    }

    private String money(java.math.BigDecimal value) {
        return value == null ? "—" : AssetMath.yuan(value, false);
    }

    private static String nextTag(String tag) {
        return FundRules.nextTag(tag);
    }

    private static String tagLabel(String tag) {
        return FundRules.label(tag);
    }

    /** 分组金额优先来自逐只持仓；快照里没有明细时才回退到手动总额。 */
    private void refreshInvestment() {
        if (investmentGrowth == null) return;
        org.json.JSONObject snapshot = readSnapshot();
        java.math.BigDecimal growth = FundGroups.total(this, snapshot, FundGroups.GROWTH);
        java.math.BigDecimal stable = FundGroups.total(this, snapshot, FundGroups.STABLE);
        boolean auto = growth != null;
        if (!auto) growth = InvestmentBuckets.value(this, InvestmentBuckets.GROWTH);
        if (stable == null) stable = InvestmentBuckets.value(this, InvestmentBuckets.STABLE);
        investmentGrowth.setText(auto
            ? "自动 " + FundGroups.count(this, snapshot, FundGroups.GROWTH) + " 只 · " + money(growth)
            : "手动 · " + (growth == null ? "点击录入总额" : money(growth)));
        investmentStable.setText(auto
            ? "自动 " + FundGroups.count(this, snapshot, FundGroups.STABLE) + " 只 · " + money(stable)
            : "手动 · " + (stable == null ? "点击录入总额" : money(stable)));
    }

    private void onInvestmentRow(String group) {
        org.json.JSONObject snapshot = readSnapshot();
        if (FundGroups.total(this, snapshot, group) == null) { editInvestmentBucket(group); return; }
        showFundGroupList(snapshot, group);
    }

    private void showFundGroupList(org.json.JSONObject snapshot, String group) {
        java.util.List<FundGroups.Row> picked = new java.util.ArrayList<>();
        for (FundGroups.Row row : FundGroups.rows(this, snapshot))
            if (group.equals(row.tag)) picked.add(row);
        if (picked.isEmpty()) {
            Toast.makeText(this, "这一组暂时没有基金，可在「全部基金分组」里改归属", Toast.LENGTH_SHORT).show();
            return;
        }
        String[] items = new String[picked.size()];
        for (int i = 0; i < picked.size(); i++)
            items[i] = picked.get(i).name + "   " + money(picked.get(i).value);
        new AlertDialog.Builder(this)
            .setTitle((FundGroups.STABLE.equals(group) ? "稳健理财" : "进取定投") + " · 点击切换归属")
            .setItems(items, (dialog, index) -> {
                FundGroups.Row row = picked.get(index);
                String tag = nextTag(row.tag);
                FundGroups.set(this, row.code, tag);
                Widget.render(this);
                refreshInvestment();
                Toast.makeText(this, row.name + " → " + tagLabel(tag), Toast.LENGTH_SHORT).show();
            })
            .setNegativeButton("关闭", null)
            .show();
    }

    /** 逐只基金分组：点一下在「进取 → 稳健 → 不计入」之间循环，改完立刻重绘小组件。 */
    private void editFundGroups() {
        org.json.JSONObject snapshot = readSnapshot();
        java.util.List<FundGroups.Row> rows = FundGroups.rows(this, snapshot);
        if (rows.isEmpty()) {
            Toast.makeText(this, "快照里还没有逐只基金明细，请先跑一次新版同步脚本", Toast.LENGTH_LONG).show();
            return;
        }
        String[] items = new String[rows.size()];
        for (int i = 0; i < rows.size(); i++)
            items[i] = rows.get(i).name + "  ·  " + rows.get(i).label() + "  ·  " + money(rows.get(i).value);
        new AlertDialog.Builder(this)
            .setTitle("基金分组（点击切换 进取 / 稳健 / 不计入）")
            .setItems(items, (dialog, index) -> {
                FundGroups.Row row = rows.get(index);
                FundGroups.set(this, row.code, nextTag(row.tag));
                Widget.render(this);
                refreshInvestment();
                editFundGroups();
            })
            .setNegativeButton("关闭", null)
            .show();
    }

    private void editInvestmentBucket(String group) {
        if (!InvestmentBuckets.GROWTH.equals(group) && !InvestmentBuckets.STABLE.equals(group)) return;
        String label = InvestmentBuckets.GROWTH.equals(group) ? "进取定投" : "稳健理财";
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        BigDecimal current = InvestmentBuckets.value(this, group);
        if (current != null) input.setText(current.toPlainString());
        input.setHint("请输入当前金额（元）");
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(22), dp(8), dp(22), 0);
        box.addView(input);
        box.addView(text("按实际金额录入。次日再次更新后才会出现真实的“较昨日”变化；留空可清除该分组值。", 13, mutedColor, false));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(label + "（元）")
            .setView(box).setNegativeButton("取消", null).setPositiveButton("保存", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String raw = input.getText().toString().trim();
            BigDecimal amount = raw.isEmpty() ? null : AssetMath.num(raw);
            if (!raw.isEmpty() && (amount == null || amount.signum() < 0)) {
                input.setError("请输入不小于 0 的有效金额");
                return;
            }
            InvestmentBuckets.set(this, group, amount, System.currentTimeMillis());
            Widget.render(this);
            dialog.dismiss();
        });
    }

    /** 本周预算卡片：剩余＝中行余额；收入与超支只展示手填值，不参与任何计算。 */
    private void refreshBudget() {
        if (budgetWeekRow == null) return;
        budgetWeekRow.setText("每周 " + Budget.weekly(config) + " 元 · 每月 " + Budget.monthly(config) + " 元");
        BigDecimal income = Budget.income(config);
        budgetIncomeRow.setText(income == null ? "未填写 · 点击录入" : AssetMath.yuan(income, false));
        BigDecimal overspend = Budget.overspend(config);
        budgetOverspendRow.setText(overspend == null ? "未填写 · 点击录入" : AssetMath.yuan(overspend, false));
        BigDecimal remain = Budget.remaining(this);
        int days = Budget.daysLeft(java.time.LocalDate.now());
        budgetRemain.setText(remain == null
            ? "日预算：暂无中国银行余额，可扫描银行短信或手动校准"
            : "日预算 " + AssetMath.yuan(Budget.daily(remain, days), false) + "/天"
              + " · 剩 " + days + " 天 · 预算剩余 " + AssetMath.yuan(remain, false));
    }

    private void editBudgetField(String field) {
        if (field == null || "week".equals(field)) { editBudget(); return; }
        boolean income = "income".equals(field);
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        BigDecimal current = income ? Budget.income(config) : Budget.overspend(config);
        if (current != null) input.setText(current.toPlainString());
        input.setHint("例如 650.00");
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(22), dp(8), dp(22), 0);
        box.addView(input);
        box.addView(text(income ? "只用于桌面展示，不参与预算剩余的计算。留空即恢复为「—」。"
            : "手动填的当月超支金额，只用于展示。留空即恢复为「—」。", 13, mutedColor, false));
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle(income ? "本月收入（元）" : "本月超支（元）")
            .setView(box).setNegativeButton("取消", null).setPositiveButton("保存", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String raw = input.getText().toString().trim();
            if (raw.isEmpty()) {
                applyWithoutDoubleRender(config.edit().putString(
                    income ? Budget.KEY_INCOME : Budget.KEY_OVERSPEND, ""));
                Widget.render(this);
                refreshBudget();
                dialog.dismiss();
                return;
            }
            BigDecimal value = AssetMath.num(raw);
            if (value == null || value.signum() < 0) {
                input.setError("请输入不小于 0 的金额");
                return;
            }
            applyWithoutDoubleRender(config.edit().putString(
                income ? Budget.KEY_INCOME : Budget.KEY_OVERSPEND, value.toPlainString()));
            Widget.render(this);
            refreshBudget();
            dialog.dismiss();
        });
    }

    /** 每周 / 每月预算：只改额度，剩余仍然直接取中行余额。 */
    private void editBudget() {
        EditText week = new EditText(this);
        week.setInputType(InputType.TYPE_CLASS_NUMBER);
        week.setText(String.valueOf(Budget.weekly(config)));
        EditText month = new EditText(this);
        month.setInputType(InputType.TYPE_CLASS_NUMBER);
        month.setText(String.valueOf(Budget.monthly(config)));
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(22), dp(8), dp(22), 0);
        box.addView(text("每周预算（元）", 13, mutedColor, false));
        box.addView(week);
        box.addView(text("每月预算（元）", 13, mutedColor, false));
        box.addView(month);
        box.addView(text("用于估算已用比例与日预算；预算剩余直接等于中国银行余额，不统计交易流水。", 13, mutedColor, false));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("预算额度")
            .setView(box).setNegativeButton("取消", null).setPositiveButton("保存", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            int w, m;
            try {
                w = Integer.parseInt(week.getText().toString().trim());
                m = Integer.parseInt(month.getText().toString().trim());
            } catch (NumberFormatException e) {
                week.setError("请输入整数金额");
                return;
            }
            if (w <= 0 || m <= 0) {
                week.setError("预算需大于 0");
                return;
            }
            applyWithoutDoubleRender(config.edit()
                .putInt(Budget.KEY_WEEKLY, w).putInt(Budget.KEY_MONTHLY, m));
            Widget.render(this);
            refreshBudget();
            dialog.dismiss();
        });
    }

    private String baselineLabel() {
        long now = System.currentTimeMillis();
        BigDecimal v = AssetMath.num(AssetHistory.lastMonthEnd(this, now));
        return AssetHistory.prevMonthLabel(now) + "总资产："
            + (v == null ? "未设置" : AssetMath.fmt(v) + " 元");
    }

    /** 上月末总资产只需填一次；此后 App 每天自动留痕，跨月自动取上月最后一天。 */
    private void editBaseline() {
        long now = System.currentTimeMillis();
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        BigDecimal cur = AssetMath.num(AssetHistory.lastMonthEnd(this, now));
        if (cur != null) input.setText(cur.toPlainString());
        input.setHint("例如 25000.00");
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(22), dp(8), dp(22), 0);
        box.addView(input);
        box.addView(text("本月攒下 = 现在总资产（基金 + 中行 + 建行）− 上月末总资产。填一次即可，之后每天自动记录。",
            13, mutedColor, false));
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle(AssetHistory.prevMonthLabel(now) + "总资产")
            .setView(box).setNegativeButton("取消", null).setPositiveButton("保存", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            BigDecimal value = AssetMath.num(input.getText().toString());
            if (value == null || value.signum() < 0) {
                input.setError("请输入大于或等于 0 的金额");
                return;
            }
            AssetHistory.setManual(this, value, now);
            Widget.render(this);
            refreshUiOnce();
            dialog.dismiss();
        });
    }

    private void renderBank(org.json.JSONObject snapshot) {
        bankSummary.setText(BankMetrics.status(this));
        bankDiag.setText(bankDiagnosis());
        bankAccounts.removeAllViews();
        overviewBanks.setText("—");
        bankTotalAmount.setText("—");
        combinedTotal.setText("—");
        overall.setText("—");
        BigDecimal fund = AssetMath.num(BankMetrics.fundRaw(snapshot));
        if (fund != null) overall.setText(AssetMath.fmt(fund));

        try {
            java.util.List<BankStore.Account> accounts = BankStore.all(this);
            if (accounts.isEmpty()) {
                row(bankAccounts, emptyState(DashboardNavigation.BANK, "还没有银行卡记录",
                    "扫描银行短信，或手动录入一条余额后即可在这里查看。",
                    "录入银行卡余额", () -> manualBank(null)));
                return;
            }
            BigDecimal bankTotal = BankStore.total(accounts);
            bankTotalAmount.setText(AssetMath.fmt(bankTotal));
            combinedTotal.setText(fund == null ? "等待基金同步" : AssetMath.fmt(fund.add(bankTotal)));
            BigDecimal pairTotal = BigDecimal.ZERO;
            boolean hasPair = false;
            long now = System.currentTimeMillis();
            for (BankStore.Account account : accounts) {
                if (bankAccounts.getChildCount() > 0) divider(bankAccounts);
                // D4：单条坏记录只降级该行，其余账户照常渲染。
                try {
                    bankAccounts.addView(accountRow(account, now));
                    if (account != null && AssetMath.bankKind(account.bank) != 0) {
                        BigDecimal amount = AssetMath.num(account.balance);
                        if (amount != null) {
                            pairTotal = pairTotal.add(amount);
                            hasPair = true;
                        }
                    }
                } catch (Exception badRow) {
                    String name = account == null ? "未知账户" : String.valueOf(account.bank);
                    bankAccounts.addView(text(name + " · 数据异常，显示 —", 13, mutedColor, false));
                }
            }
            if (hasPair) overviewBanks.setText(AssetMath.fmt(pairTotal));
            if (fund != null) overall.setText(AssetMath.fmt(fund.add(pairTotal)));
        } catch (Exception e) {
            bankAccounts.removeAllViews();
            bankAccounts.addView(text("无法读取本机保存的银行卡余额。", 13, mutedColor, false));
        }
    }

    private View accountRow(BankStore.Account account, long now) {
        LinearLayout item = new LinearLayout(this);
        item.setGravity(Gravity.CENTER_VERTICAL);
        item.setPadding(0, dp(12), 0, dp(12));
        int kind = AssetMath.bankKind(account.bank);
        if (kind != 0) {
            ImageView mark = new ImageView(this);
            mark.setImageResource(kind == 1 ? R.drawable.bank_boc : R.drawable.bank_ccb);
            mark.setScaleType(ImageView.ScaleType.FIT_CENTER);
            mark.setPadding(dp(8), dp(8), dp(8), dp(8));
            GradientDrawable tile = new GradientDrawable();
            tile.setColor(night ? 0xffE5EDFD : 0xffEDF3FC);
            tile.setCornerRadius(dp(11));
            mark.setBackground(tile);
            mark.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            LinearLayout.LayoutParams icon = new LinearLayout.LayoutParams(dp(38), dp(38));
            icon.rightMargin = dp(9);
            item.addView(mark, icon);
        }
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        titles.addView(text(account.bank, 14, textColor, true));
        boolean stale = BankStore.isStale(account, now);
        titles.addView(text("尾号 " + account.tail + (stale ? " · 超过24小时" : ""), 11, mutedColor, false));
        item.addView(titles, new LinearLayout.LayoutParams(0, -2, 1));
        TextView value = amount(17, textColor);
        BigDecimal balance = AssetMath.num(account.balance);
        value.setText((balance == null ? "—" : AssetMath.fmt(balance)) + " 元");
        value.setGravity(Gravity.END);
        item.addView(value, new LinearLayout.LayoutParams(0, -2, 1));
        return item;
    }

    private void refreshPreferenceSummaries() {
        int theme = config.getInt("widgetTheme", 0);
        String mode = theme == 1 ? "日间" : theme == 2 ? "夜间" : "跟随系统";
        int fundInterval = config.getInt("fundPeriodMinutes", 60);
        Metrics.UiStatus fundStatus = Metrics.uiStatus(config);
        backgroundFund.setText((fundInterval == 0 ? "已关闭，可手动刷新" : "约每 " + fundInterval + " 分钟")
            + (fundStatus.widgetTop.isEmpty() ? " · 待连接" : " · " + fundStatus.widgetTop));
        WidgetDesign design = new WidgetDesign(config);
        assetTrendPreference.setText(design.assetTrend.summary());
        String rangeSummary = AgendaRange.label(design.agendaDays);
        if (design.agendaDays == -1) rangeSummary += " · " + design.agendaFrom + " 至 " + design.agendaTo;
        String widgetSummary = design.showAgenda
            ? rangeSummary + (design.compactAgenda ? " · 最多 2 条" : " · 最多 3 条")
                + (design.agendaIncludeDone ? " · 含已完成" : "") : "日程已关闭";
        widgetRangePreference.setText(widgetSummary);
        workbenchPreference.setText(WorkbenchConnection.active(this) ? "日程、基金和资产使用同一连接" : "设置同一个地址和同步密码");
        assetSyncPreference.setText(AssetSync.enabled(this)
            ? config.getString(AssetSync.STATUS, "等待同步") : "复用日程地址 · 点此配对");
        WidgetAmountScale scale = WidgetAmountScale.fromStored(config.getString(WidgetAmountScale.PREFERENCE, null));
        multiplierPreference.setText(scale.enabled() ? "当前倍率 ×" + scale.value() : "原值 ×1");
        displayPreference.setText(mode + " · " + (Build.VERSION.SDK_INT >= 31
            && config.getBoolean("widgetSharp", true) ? "高清" : "标准清晰度"));
        boolean live = config.getBoolean("bankCaptureEnabled", true);
        smsPreference.setText("新短信 " + (live ? "开启" : "关闭") + " · 后台补扫 "
            + (config.getBoolean("bankBackgroundScan", live) ? "开启" : "关闭"));
    }

    /** 一眼看出短信同步卡在哪一环：权限 / 开关 / 桌面显示 / 最近短信。 */
    private String bankDiagnosis() {
        boolean canScan = hasSmsPermission(android.Manifest.permission.READ_SMS);
        boolean canReceive = hasSmsPermission(android.Manifest.permission.RECEIVE_SMS);
        boolean capture = config.getBoolean("bankCaptureEnabled", true);
        boolean showWidget = config.getBoolean("showBankOnWidget", true);
        long at = config.getLong("bankNoticeAt", 0L);
        StringBuilder b = new StringBuilder();
        b.append("接收新短信：").append(canReceive ? "已授权" : "未授权").append('\n');
        b.append("读取收件箱：").append(canScan ? "已授权" : "未授权").append('\n');
        b.append("新短信自动更新：").append(capture ? "开启" : "关闭").append('\n');
        b.append("自动扫描：后台 ").append(config.getBoolean("bankBackgroundScan", capture) ? "开启" : "关闭")
            .append(" · 打开 App ").append(config.getBoolean("bankForegroundScan", capture) ? "开启" : "关闭").append('\n');
        b.append("桌面显示银行卡：").append(showWidget ? "已允许" : "已隐藏").append('\n');
        if (at <= 0L) {
            b.append("最近短信：还没捕获到动账短信，可点「从短信补录余额」");
        } else {
            String hhmm = new java.text.SimpleDateFormat("HH:mm", java.util.Locale.CHINA)
                .format(new java.util.Date(at));
            b.append("最近短信：").append(hhmm).append(" · ")
             .append(config.getString("bankNoticeNote", ""))
             .append("（累计 ").append(config.getInt("bankNoticeCount", 0)).append(" 条）");
        }
        long scanAt = config.getLong("bankAutoScanAt", 0L);
        if (config.getBoolean("bankBackgroundScan", capture) && canScan && scanAt > 0) {
            String when = new java.text.SimpleDateFormat("MM-dd HH:mm", java.util.Locale.CHINA)
                .format(new java.util.Date(scanAt));
            b.append("\n上次后台补扫 ").append(when).append(" · ")
                .append(config.getString("bankAutoScanResult", "").replace('\n', ' '));
        } else if (config.getBoolean("bankBackgroundScan", capture) && canScan) {
            b.append("\n后台补扫：等待 Android 调度");
        }
        long foregroundAt = config.getLong("bankForegroundScanAt", 0L);
        if (config.getBoolean("bankForegroundScan", capture) && canScan && foregroundAt > 0) {
            String when = new java.text.SimpleDateFormat("MM-dd HH:mm", java.util.Locale.CHINA)
                .format(new java.util.Date(foregroundAt));
            b.append("\n上次打开时补扫 ").append(when).append(" · ")
                .append(config.getString("bankForegroundScanResult", "").replace('\n', ' '));
        }
        return b.toString();
    }

    private boolean hasSmsPermission(String name) {
        return checkSelfPermission(name) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 1001) {
            SmsScanJob.configure(this);
            SmsScanJob.catchUpNow(this);
            render();
        }
    }

    private void quickButton(LinearLayout panel, String label, Runnable action) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(label);
        button.setMinHeight(dp(44));
        button.setOnClickListener(v -> action.run());
        panel.addView(button, new LinearLayout.LayoutParams(-1, -2));
    }

    private void preferenceSwitch(LinearLayout panel, String label, String key, boolean defaultValue,
                                  Runnable afterChange) {
        Switch control = new Switch(this);
        control.setText(label);
        control.setMinHeight(dp(48));
        control.setChecked(config.getBoolean(key, defaultValue));
        control.setOnCheckedChangeListener((button, checked) -> {
            config.edit().putBoolean(key, checked).apply();
            afterChange.run();
        });
        panel.addView(control, new LinearLayout.LayoutParams(-1, -2));
    }

    private void chooseMinutes(String title, String key, int fallback, int[] choices, Runnable afterChange) {
        String[] labels = new String[choices.length];
        int active = 0, current = config.getInt(key, fallback);
        for (int i = 0; i < choices.length; i++) {
            labels[i] = choices[i] == 0 ? "关闭" : choices[i] + " 分钟";
            if (current == choices[i]) active = i;
        }
        new AlertDialog.Builder(this).setTitle(title).setSingleChoiceItems(labels, active, (dialog, index) -> {
            config.edit().putInt(key, choices[index]).apply();
            afterChange.run();
            dialog.dismiss();
        }).setNegativeButton("取消", null).show();
    }

    private LinearLayout optionsPanel() {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(20), dp(8), dp(20), dp(10));
        return panel;
    }

    private void showOptions(String title, LinearLayout panel) {
        ScrollView scroll = new ScrollView(this);
        scroll.addView(panel);
        new AlertDialog.Builder(this).setTitle(title).setView(scroll).setPositiveButton("完成", null).show();
    }

    private void amountMultiplier() {
        WidgetAmountScale current = WidgetAmountScale.fromStored(config.getString(WidgetAmountScale.PREFERENCE, null));
        LinearLayout panel = optionsPanel();
        panel.addView(text("统一调整桌面小组件里的金额。账目、收益率和预算进度使用原始数据。", 14,
            mutedColor, false));
        EditText input = new EditText(this);
        input.setSingleLine();
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL
            | InputType.TYPE_NUMBER_FLAG_SIGNED);
        input.setHint("显示倍率，例如 10 或 0.5");
        input.setContentDescription("金额显示倍率");
        input.setText(current.enabled() ? current.value() : "10");
        input.setSelectAllOnFocus(true);
        row(panel, input);

        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("狐假虎威").setView(panel)
            .setNegativeButton("取消", null)
            .setNeutralButton("恢复原值", (d, which) -> saveAmountMultiplier(WidgetAmountScale.ORIGINAL))
            .setPositiveButton("应用到桌面", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            WidgetAmountScale scale = WidgetAmountScale.parse(input.getText().toString());
            if (scale == null) {
                input.setError("请输入 48 个字符以内的整数或小数");
                return;
            }
            saveAmountMultiplier(scale);
            dialog.dismiss();
        });
    }

    private void saveAmountMultiplier(WidgetAmountScale scale) {
        SharedPreferences.Editor editor = config.edit();
        if (scale.enabled()) editor.putString(WidgetAmountScale.PREFERENCE, scale.value());
        else editor.remove(WidgetAmountScale.PREFERENCE);
        editor.apply();
        refreshPreferenceSummaries();
        Widget.render(this);
    }

    private void editAssetTrend() {
        AssetTrend current = new WidgetDesign(config).assetTrend;
        LinearLayout panel = optionsPanel();
        panel.addView(text("每个取样区间取最新的一条总资产记录。", 14, mutedColor, false));
        EditText range = trendDaysInput(panel, "显示范围（天）", current.windowDays);
        EditText step = trendDaysInput(panel, "取样步长（天）", current.stepDays);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("总资产走势").setView(panel)
            .setNegativeButton("取消", null).setPositiveButton("应用到桌面", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            int window = readDays(range, 2, AssetTrend.MAX_WINDOW);
            if (window < 0) return;
            int interval = readDays(step, 1, window - 1);
            if (interval < 0) return;
            config.edit().putInt(AssetTrend.WINDOW_KEY, window).putInt(AssetTrend.STEP_KEY, interval).apply();
            refreshPreferenceSummaries();
            Widget.render(this);
            dialog.dismiss();
        });
    }

    private EditText trendDaysInput(LinearLayout panel, String label, int days) {
        EditText input = new EditText(this);
        input.setId(View.generateViewId());
        input.setSingleLine();
        input.setInputType(InputType.TYPE_CLASS_NUMBER);
        input.setText(Integer.toString(days));
        input.setSelectAllOnFocus(true);
        TextView caption = text(label, 14, textColor, true);
        caption.setLabelFor(input.getId());
        row(panel, caption);
        panel.addView(input, new LinearLayout.LayoutParams(-1, -2));
        return input;
    }

    private int readDays(EditText input, int minimum, int maximum) {
        try {
            int days = Integer.parseInt(input.getText().toString().trim());
            if (days >= minimum && days <= maximum) return days;
        } catch (NumberFormatException ignored) {}
        input.setError("请输入 " + minimum + " 至 " + maximum + " 天");
        return -1;
    }

    private void displayOptions() {
        LinearLayout panel = optionsPanel();
        quickButton(panel, "小组件主题", () -> {
            String[] choices = {"跟随系统", "日间", "夜间"};
            int theme = Math.max(0, Math.min(2, config.getInt("widgetTheme", 0)));
            new AlertDialog.Builder(this).setTitle("小组件主题").setSingleChoiceItems(choices, theme, (d, index) -> {
                config.edit().putInt("widgetTheme", index).apply();
                Widget.render(this);
                d.dismiss();
            }).setNegativeButton("取消", null).show();
        });
        if (Build.VERSION.SDK_INT >= 31)
            preferenceSwitch(panel, "高清绘制小组件", "widgetSharp", true, () -> Widget.render(this));
        preferenceSwitch(panel, "显示银行卡及相关金额", "showBankOnWidget", true, () -> Widget.render(this));
        showOptions("桌面显示与隐私", panel);
    }

    private void allowSms(String permission) {
        if (hasSmsPermission(permission)) {
            Toast.makeText(this, "这项短信权限已授予", Toast.LENGTH_SHORT).show();
        } else {
            requestPermissions(new String[]{permission}, 1001);
        }
    }

    private void openSystemPermissions() {
        startActivity(new android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
            android.net.Uri.fromParts("package", getPackageName(), null)));
    }

    private void bankOptions() {
        LinearLayout panel = optionsPanel();
        Button scan = actionButton("从短信补录余额", true, null);
        panel.addView(scan);
        TextView scanResult = text("", 14, textColor, false);
        scanResult.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        scanResult.setPadding(dp(4), dp(8), dp(4), dp(8));
        scanResult.setVisibility(View.GONE);
        panel.addView(scanResult);

        LinearLayout automatic = new LinearLayout(this);
        automatic.setOrientation(LinearLayout.VERTICAL);
        preferenceSwitch(automatic, "收到新短信时更新", "bankCaptureEnabled", true, () -> {});
        preferenceSwitch(automatic, "打开 App 时补扫", "bankForegroundScan", true, () -> {
            SmsScanJob.configure(this);
            SmsScanJob.catchUpNow(this);
        });
        preferenceSwitch(automatic, "定期后台补扫", "bankBackgroundScan", true, () -> SmsScanJob.configure(this));
        quickButton(automatic, "后台补扫间隔", () -> chooseMinutes(
            "后台补扫间隔", "bankScanInterval", 30, new int[]{15, 30, 60, 120},
            () -> SmsScanJob.configure(this)));
        addDisclosure(panel, "自动更新", automatic);

        LinearLayout permissions = new LinearLayout(this);
        permissions.setOrientation(LinearLayout.VERTICAL);
        quickButton(permissions, "授予读取短信权限", () -> allowSms(android.Manifest.permission.READ_SMS));
        quickButton(permissions, "授予接收短信权限", () -> allowSms(android.Manifest.permission.RECEIVE_SMS));
        quickButton(permissions, "打开系统权限设置", this::openSystemPermissions);
        permissions.addView(text("红米可在系统应用信息的「其他权限」中管理通知类短信。", 13, mutedColor, false));
        addDisclosure(panel, "短信权限", permissions);

        LinearLayout balances = new LinearLayout(this);
        balances.setOrientation(LinearLayout.VERTICAL);
        quickButton(balances, "粘贴短信填写余额", this::pasteBank);
        quickButton(balances, "手动校准或新增银行卡", () -> manualBank(null));
        quickButton(balances, "删除已录入银行卡", this::deleteBank);
        addDisclosure(panel, "余额管理", balances);

        ScrollView scroll = new ScrollView(this);
        scroll.addView(panel);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("银行卡短信").setView(scroll)
            .setPositiveButton("完成", (d, w) -> { refreshUiOnce(); Widget.render(this); }).create();
        android.os.CancellationSignal scanSignal = new android.os.CancellationSignal();
        dialog.setOnDismissListener(d -> scanSignal.cancel());
        scan.setOnClickListener(v -> {
            if (!hasSmsPermission(android.Manifest.permission.READ_SMS)) {
                allowSms(android.Manifest.permission.READ_SMS);
                return;
            }
            scan.setEnabled(false);
            scanResult.setText("正在从短信查找各卡最新余额…");
            scanResult.setVisibility(View.VISIBLE);
            android.content.Context app = getApplicationContext();
            new Thread(() -> {
                String result;
                try {
                    result = SmsReceiver.scanFullInbox(app, scanSignal);
                } catch (android.os.OperationCanceledException e) {
                    return;
                }
                runOnUiThread(() -> {
                    if (!dialog.isShowing() || isDestroyed()) return;
                    scanResult.setText(result);
                    scan.setEnabled(true);
                    render();
                });
            }, "bank-sms-manual-scan").start();
        });
        dialog.show();
    }

    private void deleteBank() {
        try {
            java.util.List<BankStore.Account> accounts = BankStore.all(this);
            if (accounts.isEmpty()) { Toast.makeText(this, "暂无银行卡数据", Toast.LENGTH_SHORT).show(); return; }
            String[] labels = new String[accounts.size()];
            for (int i = 0; i < accounts.size(); i++)
                labels[i] = accounts.get(i).bank + " · " + accounts.get(i).tail;
            new AlertDialog.Builder(this).setTitle("选择要删除的银行卡")
                .setItems(labels, (d, pos) -> {
                    BankStore.Account a = accounts.get(pos);
                    new AlertDialog.Builder(this).setTitle("确认删除余额记录？")
                        .setMessage(a.bank + " · " + a.tail + "\n仅删除本机记录，不影响银行卡本身")
                        .setNegativeButton("取消", null)
                        .setPositiveButton("删除", (dd, which) -> {
                            try { BankStore.remove(this, a.bank, a.tail); render(); }
                            catch (Exception e) { Toast.makeText(this, "删除失败", Toast.LENGTH_LONG).show(); }
                        }).show();
                }).setNegativeButton("取消", null).show();
        } catch (Exception e) { Toast.makeText(this, "无法读取银行卡数据", Toast.LENGTH_LONG).show(); }
    }

    private void pasteBank() {
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(20), dp(8), dp(20), dp(8));
        panel.addView(text("复制一条包含银行名称、卡尾号和余额的短信。识别后请核对最新余额。", 14, mutedColor, false));
        EditText input = new EditText(this);
        input.setHint("长按粘贴单条短信");
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE
            | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        input.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(4000)});
        input.setSaveEnabled(false);
        input.setMinLines(3);
        input.setMaxLines(6);
        panel.addView(input);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("粘贴银行短信")
            .setView(panel).setNegativeButton("取消", null).setPositiveButton("识别", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            BankSmsParser.Result parsed = BankSmsParser.parsePasted(input.getText().toString());
            if (!parsed.canWriteBalance()) {
                input.setError(parsed.note);
                return;
            }
            input.getText().clear();
            dialog.dismiss();
            manualBank(parsed);
        });
    }

    private void manualBank(BankSmsParser.Result parsed) {
        LinearLayout panel = new LinearLayout(this);
        panel.setPadding(dp(20), dp(5), dp(20), dp(5));
        panel.setOrientation(LinearLayout.VERTICAL);
        EditText bank = new EditText(this);
        bank.setSingleLine(true);
        bank.setHint("银行名称，例如 中国银行");
        panel.addView(bank);
        EditText tail = new EditText(this);
        tail.setSingleLine(true);
        tail.setInputType(InputType.TYPE_CLASS_NUMBER);
        tail.setHint("银行卡尾号4位");
        panel.addView(tail);
        EditText balance = new EditText(this);
        balance.setSingleLine(true);
        balance.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        balance.setHint("核实余额，单位元");
        panel.addView(balance);
        if (parsed != null) {
            bank.setText(existingBankName(parsed));
            tail.setText(parsed.tail);
            balance.setText(parsed.balance);
            panel.addView(text("请核对这是该卡的最新余额。保存后按本次手动校准时间记录。", 14, mutedColor, false));
        }
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("核对银行卡余额")
            .setView(panel).setNegativeButton("取消", null).setPositiveButton("保存余额", null).create();
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String name = bank.getText().toString().trim();
            String lastFour = tail.getText().toString().trim();
            if (name.isEmpty()) { bank.setError("请输入银行名称"); return; }
            if (!lastFour.matches("[0-9]{4}")) { tail.setError("请输入四位卡尾号"); return; }
            BigDecimal value = AssetMath.num(balance.getText().toString());
            if (value == null || value.signum() < 0 || value.scale() > 2
                    || value.compareTo(BankStore.MAX_BALANCE) > 0) {
                balance.setError("请输入有效余额，最多两位小数");
                return;
            }
            long now = System.currentTimeMillis();
            BankStore.Account entry = new BankStore.Account(name, lastFour, value.toPlainString(),
                "手动核实", now, now, "manual:" + now);
            try {
                if (!BankStore.put(this, entry)) {
                    balance.setError("已有同一时间或更新的记录，请核对后重试");
                    return;
                }
            } catch (IllegalArgumentException e) {
                balance.setError("请检查银行名称和余额");
                return;
            } catch (Exception e) {
                balance.setError("无法保存本机银行卡数据，请重试");
                return;
            }
            render();
            dialog.dismiss();
            Toast.makeText(this, "银行卡余额已更新", Toast.LENGTH_SHORT).show();
        });
    }

    private String existingBankName(BankSmsParser.Result parsed) {
        int kind = AssetMath.bankKind(parsed.bank);
        if (kind == 0) return parsed.bank;
        try {
            String candidate = null;
            for (BankStore.Account account : BankStore.all(this)) {
                if (!parsed.tail.equals(account.tail)) continue;
                if (parsed.bank.equals(account.bank)) return parsed.bank;
                if (AssetMath.bankKind(account.bank) != kind) continue;
                if (candidate != null) return parsed.bank;
                candidate = account.bank;
            }
            if (candidate != null) return candidate;
        } catch (Exception ignored) { }
        return parsed.bank;
    }

    private void editWidgetRange() {
        new WidgetEditor(this, true).show();
    }

    /** P0-02：删除硬编码真实隧道域名，未配置留空，hint 用 <HTTPS_BASE_URL> 占位。 */
    private void setup() {
        if (WorkbenchConnection.active(this)) { workbenchConnection(); return; }
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(22), dp(8), dp(22), dp(8));
        EditText url = new EditText(this);
        url.setSingleLine();
        url.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        url.setHint("<HTTPS_BASE_URL>");
        url.setContentDescription("HTTPS 资产页地址");
        url.setText(config.getString("url", ""));     // 未配置 → 空串，绝不预填真实地址
        form.addView(url, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        EditText password = new EditText(this);
        password.setSingleLine();
        password.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        password.setHint("只读密码");
        password.setContentDescription("只读密码");
        form.addView(password, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("连接设置").setView(form)
            .setNegativeButton("取消", null).setPositiveButton("保存并刷新", null).create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String address = url.getText().toString().trim();
            // 校验规则沿用 setup() 原逻辑：https / host / path 仅 / 或 /snapshot.json / 无 query、fragment、userInfo
            try {
                URI uri = new URI(address);
                if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null ||
                    uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null ||
                    !(uri.getPath().isEmpty() || "/".equals(uri.getPath()) ||
                      "/snapshot.json".equals(uri.getPath()))) throw new IllegalArgumentException();
                address = new URI("https", null, uri.getHost(), uri.getPort(), "/", null, null).toString();
            } catch (Exception e) { url.setError(Metrics.TXT_ERR_URL); return; }
            String secret = password.getText().toString().trim();
            if (secret.isEmpty() && address.equals(config.getString("url", "")))
                secret = config.getString("password", "");   // 不改地址时沿用已存密码
            if (secret.isEmpty()) { password.setError(Metrics.TXT_ERR_PASSWORD); return; }
            // 不再 remove("snapshot")：遵循「失败绝不清空/保留上次数据」+ snapshot 写入权归后端
            config.edit().putString("url", address).putString("password", secret).apply();
            Widget.beginSync(this);
            dialog.dismiss();
            Widget.render(this);
            Widget.schedule(this);
        });
    }
}



















