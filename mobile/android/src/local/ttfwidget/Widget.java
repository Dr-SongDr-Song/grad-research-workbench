package local.ttfwidget;
import android.app.PendingIntent;
import android.app.job.*;
import android.appwidget.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.SizeF;
import android.widget.RemoteViews;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.math.BigDecimal;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.json.JSONObject;

public class Widget extends AppWidgetProvider {
    static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final String TOGGLE_AMOUNTS = "local.ttfwidget.TOGGLE_AMOUNTS";
    private static final String AMOUNTS_HIDDEN = "widgetAmountsHidden";
    static final String MASK = "••••";
    private static final int[] AGENDA_ROW_VIEWS = {R.id.agenda_row_one, R.id.agenda_row_two, R.id.agenda_row_three, R.id.agenda_row_four};
    private static final DateTimeFormatter DASHBOARD_CLOCK = DateTimeFormatter.ofPattern("HH:mm", Locale.CHINA);
    private static final DateTimeFormatter DASHBOARD_DATE = DateTimeFormatter.ofPattern("MM/dd", Locale.CHINA);

    // v1.26 配色：红=盈 / 绿=亏 / 灰=零 / 蓝=攒下强调 / 主色=存量数字
    static final int D_UP = 0xffB12A3B, D_DOWN = 0xff177053, D_ZERO = 0xff8A94A6,
                     D_VALUE = 0xff304F73, D_BLUE = 0xff1D6FB8;
    static final int N_UP = 0xffFF7C8A, N_DOWN = 0xff5FD3A8, N_ZERO = 0xff78808C,
                     N_VALUE = 0xffF2F2F3, N_BLUE = 0xff6BA8E8;
    // 兼容旧引用名
    static final int C_UP = D_UP, C_DOWN = D_DOWN, C_NEUTRAL = D_VALUE;
    static final int C_UP_DARK = N_UP, C_DOWN_DARK = N_DOWN, C_NEUTRAL_LIGHT = N_VALUE;
    static final int C_LABEL_LIGHT = 0xff435471, C_LABEL_DARK = 0xffA6A6AB;

    /**
     * v1.15 夜间模式：卡片/色块/分隔线/默认字色走 res/values-night 资源（inflate 时随系统主题自动解析）；
     * 涨跌与中性色是「按数值动态决定」的，无法用资源 qualifier，只能在 render 时用当前配置解析后写入。
     * 系统切主题会让桌面重新 inflate 布局（静态资源即时生效），动态字色则由 30 分钟一次的系统
     * updatePeriodMillis 重绘兜底（见 res/xml/widget.xml）。
     */
    static boolean isNight(Context c) {
        return (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
    }

    /**
     * v2.5 token 化：动态涨跌/攒下色在绘制时从 colors.xml 语义 token 解析，
     * 静态常量仅作为无 Context 的冻结签名兜底（数值与 token 一致）。
     */
    static final int SEM_UP = 0, SEM_DOWN = 1, SEM_ZERO = 2, SEM_BLUE = 3;
    private static int resolveColor(android.content.res.Resources res, Context c, int id) {
        try { return res.getColor(id, c.getTheme()); }
        catch (Throwable ignored) { return c.getColor(id); }
    }
    private static android.content.res.Resources nightResources(Context c) {
        android.content.res.Resources base = c.getResources();
        Configuration override = new Configuration(base.getConfiguration());
        override.uiMode = (override.uiMode & ~Configuration.UI_MODE_NIGHT_MASK)
            | Configuration.UI_MODE_NIGHT_YES;
        return c.createConfigurationContext(override).getResources();
    }
    private static Palette palette(Context c, boolean night, android.content.res.Resources res) {
        Palette p = new Palette();
        p.up = resolveColor(res, c, R.color.up_red);
        p.down = resolveColor(res, c, R.color.down_green);
        // w_* token 的历史色值与 v2.4 静态常量逐一对应，M 档视觉零回归。
        p.zero = resolveColor(res, c, R.color.w_zero);
        p.value = resolveColor(res, c, R.color.w_value);
        p.blue = resolveColor(res, c, R.color.w_blue);
        return p;
    }
    private static Palette fallbackPalette(boolean night) {
        Palette p = new Palette();
        p.up = night ? N_UP : D_UP;
        p.down = night ? N_DOWN : D_DOWN;
        p.zero = night ? N_ZERO : D_ZERO;
        p.value = night ? N_VALUE : D_VALUE;
        p.blue = night ? N_BLUE : D_BLUE;
        return p;
    }
    /** 供设置页等无小组件 Palette 的调用点读取同一套 token。 */
    static int semanticColor(Context c, boolean night, int semantic) {
        Palette p = palette(c, night, c.getResources());
        switch (semantic) {
            case SEM_DOWN: return p.down;
            case SEM_ZERO: return p.zero;
            case SEM_BLUE: return p.blue;
            default: return p.up;
        }
    }

    // ===== §7.5 冻结签名 =====
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", 0); }
    static ComponentName component(Context c) { return new ComponentName(c, Widget.class); }

    /**
     * §7.5 冻结签名。P0-04 修复：原先仅在 getPendingJob(42)==null 才排程，
     * job 42 残留 pending 时刷新永久无效；现取消旧 42 后无条件重排，保证每次
     * 「发起同步」都能落到一次真实 job 上（并发保护由后端状态机 + 前端按钮禁用兜底）。
     */
    static void schedule(Context c) {
        if (WorkbenchConnection.active(c)) { AssetSync.request(c, true); return; }
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (jobs == null) return;
        ensurePeriodic(c);
        ComponentName service = new ComponentName(c, Refresh.class);
        jobs.cancel(42);
        jobs.schedule(new JobInfo.Builder(42, service).setRequiredNetworkType(1).build());
    }

    /** 仅保证周期 job 41 存在，不强制手动同步（供 Settings.onStart 使用，避免每次回前台都重排）。 */
    static void ensurePeriodic(Context c) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (jobs == null) return;
        if (WorkbenchConnection.active(c)) {
            jobs.cancel(41);
            jobs.cancel(42);
            AssetSync.configure(c);
            return;
        }
        ComponentName service = new ComponentName(c, Refresh.class);
        SharedPreferences config = prefs(c);
        int minutes = config.getInt("fundPeriodMinutes", 60);
        if (minutes == 0 || config.getString("url", "").isEmpty()) {
            jobs.cancel(41);
            return;
        }
        long interval = minutes * 60_000L;
        JobInfo existing = jobs.getPendingJob(41);
        if (existing == null || existing.getIntervalMillis() != interval)
            jobs.schedule(new JobInfo.Builder(41, service).setRequiredNetworkType(1)
                .setPersisted(true).setPeriodic(interval).build());
    }

    /**
     * §7.4 规则 6 / §2.4 规则 2：重启兜底。
     * syncState==SYNCING 且 lastAttemptAtUtc 距今 > 30s 且无在途 job ⇒ FAILED + INTERRUPTED。
     * lastAttemptAtUtc 缺失/非法时 utcMillis 返回 0，等价于「早已超时」，保守避免永久卡死。
     * Widget.render() 与 Settings.onStart() 都调用本方法，保证两端同源。
     */
    static void recoverStaleSyncing(Context c) {
        SharedPreferences p = prefs(c);
        if (!Metrics.ST_SYNCING.equals(p.getString("syncState", ""))) return;
        long started = Metrics.utcMillis(p.getString("lastAttemptAtUtc", ""));
        if (System.currentTimeMillis() - started <= 30_000L) return;
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (jobs != null && jobs.getPendingJob(42) != null) return;   // 仍有在途 job，不误判
        p.edit().putString("syncState", Metrics.ST_FAILED)
                .putString("syncErrorCode", Metrics.EC_INTERRUPTED).apply();
    }

    /**
     * 前端「发起同步」写 SYNCING 三件套（§7.3 写入权裁决）：
     * 不再写任何中文 syncStatus；不写 snapshot / lastSuccessAtUtc。
     */
    static void beginSync(Context c) {
        prefs(c).edit()
            .putString("syncState", Metrics.ST_SYNCING)
            .putString("lastAttemptAtUtc", Metrics.nowUtcIso())
            .putString("syncErrorCode", "")
            .apply();
    }

    @Override public void onReceive(Context c, Intent intent) {
        if (TOGGLE_AMOUNTS.equals(intent.getAction())) {
            SharedPreferences config = prefs(c);
            config.edit().putBoolean(AMOUNTS_HIDDEN, !config.getBoolean(AMOUNTS_HIDDEN, false)).apply();
            render(c);
            return;
        }
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(c);
            AgendaSync.configure(c);
            AssetSync.configure(c);
            ensurePeriodic(c);
            if (manager.getAppWidgetIds(component(c)).length > 0) render(c);
            return;
        }
        super.onReceive(c, intent);
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        render(c);
        // updatePeriodMillis=30min 的系统重绘也会走到这里：只在「从未同步过」时发起网络同步，
        // 其余情况只做轻量重绘 + 保底小时同步，避免半小时一次打后端。
        SharedPreferences config = prefs(c);
        if (config.getInt("fundPeriodMinutes", 60) != 0 && !config.getString("url", "").isEmpty()
                && config.getString("lastSuccessAtUtc", "").isEmpty()) schedule(c);
        else ensurePeriodic(c);
        AgendaSync.configure(c);
        AssetSync.configure(c);
    }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager manager,
                                                    int widgetId, Bundle options) {
        render(c);
    }

    @Override public void onDisabled(Context c) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (jobs != null) { jobs.cancel(41); jobs.cancel(42); }
    }

    /** §7.5 冻结签名；null / 解析失败统一「暂无数据」（P1-03 文案统一）。 */
    static String amount(JSONObject j, String key, boolean signed) {
        if (j == null || j.isNull(key)) return Metrics.TXT_NO_DATA;
        try {
            return String.format(Locale.CHINA, signed ? "%+,.2f 元" : "%,.2f 元",
                new java.math.BigDecimal(j.getString(key)));
        } catch (Exception e) { return Metrics.TXT_NO_DATA; }
    }

    /**
     * §7.5 冻结签名。P1-01 修复：
     * ① 零值（+0.00 / -0.00 / 0.00，带或不带「 元」）一律中性 #304F73；
     * ② 兼容 Widget.populate 去掉单位后的 "+0.00" 与 Settings 带单位的 "+0.00 元"；
     * ③ 无符号数值（总资产）与非数值占位（暂无数据等）一律中性；
     * ④ 涨红 #B12A3B / 跌绿 #177053 保留，不反转。
     */
    static int changeColor(String value) {
        if (value == null) return C_NEUTRAL;
        String s = value.replace(" 元", "").replace("元", "").trim();
        boolean positive = s.startsWith("+"), negative = s.startsWith("-");
        if (!positive && !negative) return C_NEUTRAL;
        String digits = s.substring(1).replace(",", "").trim();
        try {
            if (new java.math.BigDecimal(digits).signum() == 0) return C_NEUTRAL;
        } catch (Exception e) { return C_NEUTRAL; }
        return positive ? C_UP : C_DOWN;
    }

    /** 数值符号：1 正 / -1 负 / 0 明确为零 / 9 非数值 */
    static int signOf(String raw) {
        if (raw == null) return 9;
        String t = raw.replace(" 元", "").replace("元", "").replace(",", "").trim();
        try { return new java.math.BigDecimal(t).signum(); }
        catch (Exception e) { return 9; }
    }

    /**
     * v1.26 配色口径：
     * ① 存量数字（无符号，如总资产/余额）→ 主文字色；
     * ② 本月攒下（metric 20）→ 蓝色强调，净流出转绿，为 0 灰；
     * ③ 收益类（带 +/- 号）→ 正红 / 负绿 / 零灰；占位文案（—/待更新）一律灰。
     */
    static int valueColor(int metric, String raw, boolean darkBack) {
        return valueColor(metric, raw, darkBack, fallbackPalette(darkBack));
    }

    /** token 版本：语义与冻结签名完全一致，仅色值来源改为 colors.xml。 */
    private static int valueColor(int metric, String raw, boolean darkBack, Palette p) {
        int s = signOf(raw);
        if (s == 9) return p.zero;
        if (metric == 20 || metric == BankMetrics.MONTH_SAVE) {
            if (s > 0) return p.blue;
            if (s < 0) return p.down;
            return p.zero;
        }
        boolean signed = raw != null && (raw.startsWith("+") || raw.startsWith("-"));
        if (!signed) return p.value;
        if (s > 0) return p.up;
        if (s < 0) return p.down;
        return p.zero;
    }

    /** P1-02：深蓝底（color=5）不再强制纯白抹掉涨跌色，改用 §6.3 高对比变体。 */
    static int changeColorOnDark(String value) {
        int c = changeColor(value);
        if (c == C_UP) return C_UP_DARK;
        if (c == C_DOWN) return C_DOWN_DARK;
        return C_NEUTRAL_LIGHT;
    }

    // ===== §7.5 冻结签名；后端 Refresh 在 finally 调用 =====
    static void render(Context c) {
        if (Looper.myLooper() != Looper.getMainLooper()) {
            Context app = c.getApplicationContext();
            new Handler(Looper.getMainLooper()).post(() -> render(app));
            return;
        }
        recoverStaleSyncing(c);
        Metrics.migrate(prefs(c));

        SharedPreferences config = prefs(c);
        JSONObject snapshot;
        try { snapshot = new JSONObject(config.getString("snapshot", "")); }
        catch (Exception e) { snapshot = new JSONObject(); }
        // 只给确实在当天获取到的账户快照留下当日历史记录。不能把旧缓存当作当天资产，
        // 否则上月末基线和较昨日金额变化会被假数据污染。
        try {
            long observedAt = Metrics.utcMillis(snapshot.optString("fetchedAtUtc"));
            long now = System.currentTimeMillis();
            if (AssetHistory.sameDay(observedAt, now)) {
                AssetHistory.record(c, BankMetrics.currentTotal(c, snapshot), now);
                AssetHistory.recordFund(c, AssetMath.num(BankMetrics.fundRaw(snapshot)), now);
                FundGroups.recordDay(c, snapshot, observedAt, now);
                InvestmentBuckets.recordCash(c, AssetMath.num(snapshot.optString("cashAssets", "")), observedAt, now);
                BankStore.recordDailyBalances(c, now);
            }
        } catch (Throwable ignored) { }
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        int[] ids = manager.getAppWidgetIds(component(c));
        if (ids.length == 0) return;
        Metrics.UiStatus status = Metrics.uiStatus(config);
        WidgetDesign design = new WidgetDesign(config);
        LocalDate today = LocalDate.now(ZONE);
        List<JSONObject> agenda = design.showAgenda ? ResearchAgenda.forWidget(c, design) : null;
        List<JSONObject> dashboardAgenda = design.showAgenda ? ResearchAgenda.forDashboard(c, design, today) : null;
        PendingIntent openAgenda = PendingIntent.getActivity(c, 71,
            new Intent(c, Settings.class).setAction(Settings.OPEN_AGENDA), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent open = PendingIntent.getActivity(c, 0,
            new Intent(c, Settings.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent toggle = PendingIntent.getBroadcast(c, 0,
            new Intent(c, Widget.class).setAction(TOGGLE_AMOUNTS), PendingIntent.FLAG_IMMUTABLE);
        boolean sharp = Build.VERSION.SDK_INT >= 31 && config.getBoolean("widgetSharp", true);
        android.content.res.Resources resources = c.getResources();
        for (int id : ids) {
            Bundle options = manager.getAppWidgetOptions(id);
            SizeF size = reportedSize(resources.getConfiguration(), options);
            WidgetSizeTier tier = WidgetSizeTier.from(size.getWidth(), size.getHeight());
            float aspect = WidgetTypography.aspectFor(size.getWidth(), size.getHeight());
            List<JSONObject> visibleAgenda = tier == WidgetSizeTier.TALL ? dashboardAgenda : agenda;
            int pixelWidth = 560;
            if (sharp) {
                android.util.DisplayMetrics screen = resources.getDisplayMetrics();
                int estimated = size.getWidth() > 0 ? Math.round(size.getWidth() * screen.density)
                    : screen.widthPixels;
                // L 档上限仍为 1440px；S/M 保留原 720~1440 护栏，防止 launcher OOM。
                pixelWidth = Math.max(720, Math.min(1440, estimated));
            }
            try {
                manager.updateAppWidget(id, views(c, config, snapshot, status, design, visibleAgenda, today, tier, id,
                    aspect, pixelWidth, open, toggle, openAgenda));
            } catch (RuntimeException e) {
                if (pixelWidth == 560) throw e;
                android.util.Log.w("TTFundWidget", "Launcher rejected the high-resolution widget", e);
                manager.updateAppWidget(id, views(c, config, snapshot, status, design, visibleAgenda, today, tier, id,
                    aspect, 560, open, toggle, openAgenda));
            }
        }
    }

    private static RemoteViews views(Context c, SharedPreferences config, JSONObject snapshot,
                                     Metrics.UiStatus status, WidgetDesign design, List<JSONObject> agenda,
                                     LocalDate today, WidgetSizeTier tier, int widgetId, float aspect, int pixelWidth,
                                     PendingIntent open, PendingIntent toggle, PendingIntent openAgenda) {
        boolean compact = tier == WidgetSizeTier.S;
        boolean hasAgenda = !compact && agenda != null;
        int layout = tier == WidgetSizeTier.TALL ? R.layout.widget_dashboard
            : tier == WidgetSizeTier.M ? R.layout.widget_home_m : R.layout.widget_home_s;
        RemoteViews view = new RemoteViews(c.getPackageName(), layout);
        WidgetPicture picture = artwork(c, config, snapshot, status, design, agenda, today, tier, aspect, pixelWidth);
        Bitmap image = picture.image;
        if (pixelWidth > 560 && Build.VERSION.SDK_INT >= 31) image = image.asShared();
        view.setImageViewBitmap(R.id.artwork, image);
        view.setContentDescription(R.id.root, picture.description + "，点击打开应用");
        view.setContentDescription(R.id.visibility_toggle, picture.hidden ? "显示桌面金额" : "隐藏桌面金额");
        view.setOnClickPendingIntent(R.id.root, open);
        view.setOnClickPendingIntent(R.id.visibility_toggle, toggle);
        bindBudget(c, view, tier);
        if (tier == WidgetSizeTier.TALL) {
            bindDashboardAgenda(c, view, agenda, today, design.agendaRows, openAgenda);
        } else {
            bindCompactAgenda(c, view, agenda, today, openAgenda);
        }
        return view;
    }

    /** v2.8.2：日预算卡片仍可点击修改周额度；收入、超支沿用手动录入。 */
    private static void bindBudget(Context context, RemoteViews view, WidgetSizeTier tier) {
        if (tier == WidgetSizeTier.TALL) {
            bindInvestment(context, view, R.id.invest_growth, InvestmentBuckets.GROWTH, 85, "进取定投，点击更新分组金额");
            bindInvestment(context, view, R.id.invest_stable, InvestmentBuckets.STABLE, 86, "稳健理财，点击更新分组金额");
            bindBudgetField(context, view, R.id.budget_overspend, "overspend", 82, "本月超支，点击手动录入");
        }
        if (tier != WidgetSizeTier.S)
            bindBudgetField(context, view, R.id.budget_income, "income", 81, "本月收入，点击手动录入");
        bindBudgetField(context, view, R.id.budget_week, "week", 83, "日预算，点击修改每周与每月预算");
    }

    private static void bindInvestment(Context context, RemoteViews view, int id, String group,
                                        int request, String description) {
        view.setContentDescription(id, description);
        Intent intent = new Intent(context, Settings.class).setAction(Settings.OPEN_INVESTMENT)
            .putExtra(Settings.INVESTMENT_GROUP, group);
        view.setOnClickPendingIntent(id,
            PendingIntent.getActivity(context, request, intent, PendingIntent.FLAG_IMMUTABLE));
    }

    private static void bindBudgetField(Context context, RemoteViews view, int id, String field,
                                        int request, String description) {
        view.setContentDescription(id, description);
        Intent intent = new Intent(context, Settings.class).setAction(Settings.OPEN_BUDGET)
            .putExtra(Settings.BUDGET_FIELD, field);
        view.setOnClickPendingIntent(id, PendingIntent.getActivity(context, request, intent, PendingIntent.FLAG_IMMUTABLE));
    }

    private static void bindDashboardAgenda(Context context, RemoteViews view, List<JSONObject> items, LocalDate today,
                                            int rows, PendingIntent openAgenda) {
        int shown = items == null ? 0 : Math.min(items.size(), WidgetDesign.clampRows(rows));
        int invisible = android.view.View.INVISIBLE;
        int visible = android.view.View.VISIBLE;
        view.setViewVisibility(R.id.agenda_open, items == null ? invisible : visible);
        if (items != null) {
            view.setContentDescription(R.id.agenda_open, "科研日程，共 " + items.size() + " 项，查看全部");
            view.setOnClickPendingIntent(R.id.agenda_open, openAgenda);
        }
        for (int i = 0; i < AGENDA_ROW_VIEWS.length; i++) {
            int id = AGENDA_ROW_VIEWS[i];
            view.setViewVisibility(id, i < shown ? visible : invisible);
            if (i >= shown) continue;
            JSONObject item = items.get(i);
            LocalDate day = LocalDate.parse(item.optString("date"));
            String key = ResearchAgenda.eventKey(item);
            Intent intent = new Intent(context, Settings.class).setAction(Settings.OPEN_AGENDA_ITEM)
                .setData(android.net.Uri.fromParts("ttfund-agenda", key, null)).putExtra(Settings.AGENDA_ITEM_KEY, key);
            view.setOnClickPendingIntent(id, PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE));
            view.setContentDescription(id, ResearchAgenda.title(item) + "，" + day + "，" + countdown(item, today, day));
        }
    }

    private static String countdown(JSONObject item, LocalDate today, LocalDate day) {
        return AgendaRange.countdown(AgendaRange.daysUntil(today, day), "deadline".equals(item.optString("kind")),
            item.optBoolean("done"));
    }

    private static SizeF reportedSize(Configuration config, Bundle options) {
        boolean landscape = config.orientation == Configuration.ORIENTATION_LANDSCAPE;
        int width = options.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH
            : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        int height = options.getInt(landscape ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
            : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);

        if (Build.VERSION.SDK_INT >= 31) {
            List<SizeF> sizes = options.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            if (sizes != null) {
                SizeF closest = null;
                float best = Float.POSITIVE_INFINITY;
                for (SizeF candidate : sizes) {
                    float w = candidate.getWidth(), h = candidate.getHeight();
                    if (w <= 0 || h <= 0) continue;
                    float distance = width > 0 && height > 0
                        ? Math.abs(w - width) / width + Math.abs(h - height) / height
                        : -(landscape ? w : h);
                    if (distance < best) {
                        closest = candidate;
                        best = distance;
                    }
                }
                if (closest != null) return closest;
            }
        }
        return new SizeF(width, height);
    }

    static Bitmap preview(Context context, WidgetDesign design, int pixelWidth,
                          WidgetSizeTier example, int widgetId) {
        SharedPreferences config = prefs(context);
        JSONObject snapshot;
        try { snapshot = new JSONObject(config.getString("snapshot", "")); }
        catch (Exception e) { snapshot = new JSONObject(); }
        WidgetSizeTier tier = example == null ? WidgetSizeTier.TALL : example;
        float aspect = tier.exampleAspect;
        if (example == null) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(component(context));
            if (ids.length > 0) {
                int target = ids[0];
                for (int id : ids) if (id == widgetId) target = id;
                SizeF size = reportedSize(context.getResources().getConfiguration(), manager.getAppWidgetOptions(target));
                tier = WidgetSizeTier.from(size.getWidth(), size.getHeight());
                aspect = WidgetTypography.aspectFor(size.getWidth(), size.getHeight());
            }
        }
        LocalDate today = LocalDate.now(ZONE);
        List<JSONObject> agenda = null;
        if (tier != WidgetSizeTier.S && design.showAgenda) {
            agenda = tier == WidgetSizeTier.TALL ? ResearchAgenda.forDashboard(context, design, today)
                : ResearchAgenda.forWidget(context, design);
        }
        return artwork(context, config, snapshot, Metrics.uiStatus(config), design, agenda, today, tier, aspect, pixelWidth).image;
    }

    private static final class Palette {
        int up, down, zero, value, blue;
    }

    private static final class WidgetPicture {
        final Bitmap image;
        final String description;
        final boolean hidden;
        WidgetPicture(Bitmap image, String description, boolean hidden) {
            this.image = image;
            this.description = description;
            this.hidden = hidden;
        }
    }

    private static final class Investments {
        final BigDecimal growth, stable, cash;
        final AssetDelta growthDelta, stableDelta, cashDelta;

        Investments(Context context, JSONObject snapshot, boolean configured, boolean hidden, long now) {
            BigDecimal automaticGrowth = FundGroups.total(context, snapshot, FundGroups.GROWTH);
            BigDecimal automaticStable = FundGroups.total(context, snapshot, FundGroups.STABLE);
            growth = automaticGrowth != null ? automaticGrowth : InvestmentBuckets.value(context, InvestmentBuckets.GROWTH);
            stable = automaticStable != null ? automaticStable : InvestmentBuckets.value(context, InvestmentBuckets.STABLE);
            cash = configured ? AssetMath.num(snapshot.optString("cashAssets", "")) : null;
            boolean fresh = AssetHistory.sameDay(Metrics.utcMillis(snapshot.optString("fetchedAtUtc")), now);
            growthDelta = hidden ? null : groupDelta(context, InvestmentBuckets.GROWTH, automaticGrowth, fresh, now);
            stableDelta = hidden ? null : groupDelta(context, InvestmentBuckets.STABLE, automaticStable, fresh, now);
            cashDelta = !hidden && fresh ? InvestmentBuckets.yesterday(context, InvestmentBuckets.CASH, cash, now) : null;
        }

        private static AssetDelta groupDelta(Context context, String group, BigDecimal automatic,
                                           boolean fresh, long now) {
            if (automatic != null) return fresh ? FundGroups.yesterday(context, group, automatic, now) : null;
            return InvestmentBuckets.yesterday(context, group, InvestmentBuckets.valueOn(context, group, now), now);
        }
    }

    private static String investmentDescription(String label, String amount, AssetDelta delta, WidgetAmountScale scale) {
        return "，" + label + " " + amount + "，较昨日 " + (delta == null ? "暂无可比记录" : scale.change(delta));
    }

    private static WidgetPicture artwork(Context c, SharedPreferences config, JSONObject snapshot,
                                         Metrics.UiStatus st, WidgetDesign design, List<JSONObject> agenda,
                                         LocalDate today, WidgetSizeTier tier, float aspect, int pixelWidth) {
        boolean night = design.theme == 2 || (design.theme == 0 && isNight(c));
        android.content.res.Resources res = c.getResources();
        if (design.theme != 0) {
            Configuration override = new Configuration(res.getConfiguration());
            override.uiMode = (override.uiMode & ~Configuration.UI_MODE_NIGHT_MASK)
                | (night ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
            res = c.createConfigurationContext(override).getResources();
        }
        if (tier == WidgetSizeTier.TALL)
            return dashboardArt(c, config, snapshot, st, design, agenda, today, res, night, aspect, pixelWidth);
        return compactDashboardArt(c, config, snapshot, st, design, agenda, today, res, night, aspect, pixelWidth, tier);
    }

    private static WidgetPicture dashboardArt(Context context, SharedPreferences config, JSONObject snapshot,
                                               Metrics.UiStatus status, WidgetDesign design, List<JSONObject> agenda,
                                               LocalDate today, android.content.res.Resources res, boolean night,
                                               float aspect, int pixelWidth) {
        WidgetTypography typography = new WidgetTypography(night,
            res.getFont(R.font.widget_label_regular), res.getFont(R.font.widget_label_semibold),
            res.getFont(R.font.widget_amount_semibold), WidgetSizeTier.TALL, aspect, pixelWidth,
            night ? BudgetArt.NIGHT_BACKGROUND : BudgetArt.DAY_BACKGROUND,
            resolveColor(res, context, R.color.widget_card_bg), resolveColor(res, context, R.color.widget_agenda_bg),
            res.getConfiguration().fontScale);
        WidgetAmountScale scale = WidgetAmountScale.fromStored(config.getString(WidgetAmountScale.PREFERENCE, null));
        BudgetArt art = new BudgetArt(typography, night, scale);
        boolean hidden = config.getBoolean(AMOUNTS_HIDDEN, false);
        boolean showBanks = config.getBoolean("showBankOnWidget", true);

        java.math.BigDecimal totalValue = !hidden && showBanks ? BankMetrics.currentTotal(context, snapshot) : null;
        String total = hidden ? MASK : showBanks ? scale.yuan(totalValue, false) : "已隐藏";

        long lastSuccess = Metrics.utcMillis(config.getString("lastSuccessAtUtc", ""));
        if (lastSuccess == 0) lastSuccess = Metrics.utcMillis(snapshot.optString("fetchedAtUtc"));
        if (showBanks && config.getBoolean("bankNoticeWrote", false))
            lastSuccess = Math.max(lastSuccess, config.getLong("bankNoticeAt", 0L));
        boolean failed = Metrics.ST_FAILED.equals(status.state);
        String update = lastSuccess == 0 ? (failed ? "同步失败" : "待同步") : "更新于 "
            + DASHBOARD_CLOCK.format(Instant.ofEpochMilli(lastSuccess).atZone(ZoneId.systemDefault()))
            + (failed ? " · 同步失败" : "");
        long now = System.currentTimeMillis();
        List<AssetTrend.Point> history = hidden || !showBanks ? null : AssetHistory.trend(context, design.assetTrend, today);
        art.overview(total, hidden, history, design.assetTrend, today,
            hidden ? null : AssetHistory.monthlyDelta(context, totalValue, now),
            AssetHistory.prevMonthShort(now));

        Investments investments = new Investments(context, snapshot, status.configured, hidden, now);
        String growth = hidden ? MASK : scale.yuan(investments.growth, false);
        String stable = hidden ? MASK : scale.yuan(investments.stable, false);
        String active = hidden ? MASK : scale.yuan(investments.cash, false);
        art.strategy(growth, investments.growthDelta, stable, investments.stableDelta, hidden);
        art.cash(active, investments.cashDelta, hidden);

        String ccb = hidden ? MASK : !showBanks ? "已隐藏"
            : scale.yuan(AssetMath.num(BankMetrics.ccb(context)), false);
        art.bank(ccb, BitmapFactory.decodeResource(res, R.drawable.bank_ccb));

        java.math.BigDecimal income = Budget.income(config);
        java.math.BigDecimal overspend = Budget.overspend(config);
        String incomeText = scale.yuan(income, false);
        String overspendText = scale.yuan(overspend, false);
        art.income(incomeText, hidden);
        art.overspend(overspendText, hidden, overspend != null && scale.signOf(overspend) > 0);

        java.math.BigDecimal remaining = showBanks ? Budget.remaining(context) : null;
        int weekly = Budget.weekly(config);
        int days = Budget.daysLeft(today);
        float remainingFraction = Budget.fraction(remaining, weekly);
        String dailyText = scale.yuan(Budget.daily(remaining, days), false);
        String weeklyText = scale.yuan(BigDecimal.valueOf(weekly), false);
        art.week(dailyText, weeklyText,
            remaining == null ? "—" : Budget.percent(remainingFraction), remainingFraction, days, hidden);
        art.eye(hidden);

        if (agenda != null) {
            String placeholder = agenda.isEmpty() ? ResearchAgenda.emptyMessage(context) : "";
            art.agenda(agenda, placeholder, today, design.agendaRows, design.agendaUrgentDays);
        }

        StringBuilder description = new StringBuilder(hidden ? "资产与收支金额已隐藏" : "账户总资产 " + total);
        if (!hidden) {
            if (showBanks) description.append("，总资产走势 ").append(design.assetTrend.summary());
            description.append(investmentDescription("进取定投", growth, investments.growthDelta, scale));
            description.append(investmentDescription("稳健理财", stable, investments.stableDelta, scale));
            description.append(investmentDescription("活期宝", active, investments.cashDelta, scale));
            description.append("，建设银行 ").append(ccb);
            description.append("，本月收入 ").append(income == null ? "未填写" : incomeText);
            description.append("，本月超支 ").append(overspend == null ? "未填写" : overspendText);
            description.append("，日预算 ").append(dailyText)
                .append("，每周预算 ").append(weeklyText).append("，预算剩余 ")
                .append(scale.yuan(remaining, false))
                .append("，剩余 ").append(days).append(" 天");
        }
        return new WidgetPicture(typography.bitmap(), description + "，" + update, hidden);
    }

    private static int INK(boolean night) { return night ? 0xffF3F5F3 : 0xff151918; }

    private static int MASK_INK(boolean night) { return night ? 0xffA9B8B1 : 0xff4A534E; }

    /**
     * v2.5 S 档紧凑绘制：固定展示「总资产 + 本月攒下」，不画下部卡片与日程；
     * 仅过滤显示，不修改 design/layout 或任何偏好。
     */
    /**
     * v2.5 S 档紧凑绘制：固定展示「总资产 + 本月攒下」，不画下部卡片与日程；
     * 仅过滤显示，不修改 design/layout 或任何偏好。
     */
    /** 中小档统一走和 5×6 相同的视觉语言，只是按高度裁掉后面的区块。 */
    private static WidgetPicture compactDashboardArt(Context context, SharedPreferences config, JSONObject snapshot,
            Metrics.UiStatus status, WidgetDesign design, List<JSONObject> agenda, LocalDate today,
            android.content.res.Resources res, boolean night, float aspect, int pixelWidth, WidgetSizeTier tier) {
        WidgetTypography typography = new WidgetTypography(night,
            res.getFont(R.font.widget_label_regular), res.getFont(R.font.widget_label_semibold),
            res.getFont(R.font.widget_amount_semibold), tier, aspect, pixelWidth,
            night ? BudgetArt.NIGHT_BACKGROUND : BudgetArt.DAY_BACKGROUND,
            resolveColor(res, context, R.color.widget_card_bg), resolveColor(res, context, R.color.widget_agenda_bg),
            res.getConfiguration().fontScale);
        WidgetAmountScale scale = WidgetAmountScale.fromStored(config.getString(WidgetAmountScale.PREFERENCE, null));
        BudgetArt art = new BudgetArt(typography, night, scale);
        BudgetArt.Data d = new BudgetArt.Data();
        boolean hidden = config.getBoolean(AMOUNTS_HIDDEN, false);
        boolean showBanks = config.getBoolean("showBankOnWidget", true);
        d.hidden = hidden;
        long now = System.currentTimeMillis();

        BigDecimal totalValue = !hidden && showBanks ? BankMetrics.currentTotal(context, snapshot) : null;
        d.total = hidden ? MASK : showBanks ? scale.yuan(totalValue, false) : "已隐藏";
        d.monthChange = hidden ? null : AssetHistory.monthlyDelta(context, totalValue, now);
        d.trend = design.assetTrend;
        d.history = hidden || !showBanks ? null : AssetHistory.trend(context, d.trend, today);
        Investments investments = new Investments(context, snapshot, status.configured, hidden, now);
        d.active = hidden ? MASK : scale.yuan(investments.cash, false);
        d.ccb = hidden ? MASK : !showBanks ? "已隐藏"
            : scale.yuan(AssetMath.num(BankMetrics.ccb(context)), false);
        d.ccbLogo = BitmapFactory.decodeResource(res, R.drawable.bank_ccb);
        d.growth = hidden ? MASK : scale.yuan(investments.growth, false);
        d.stable = hidden ? MASK : scale.yuan(investments.stable, false);
        d.cashDelta = investments.cashDelta;
        d.growthDelta = investments.growthDelta;
        d.stableDelta = investments.stableDelta;

        d.income = scale.yuan(Budget.income(config), false);
        BigDecimal remaining = showBanks ? Budget.remaining(context) : null;
        int weekly = Budget.weekly(config);
        d.days = Budget.daysLeft(today);
        d.fraction = Budget.fraction(remaining, weekly);
        d.weekly = scale.yuan(BigDecimal.valueOf(weekly), false);
        d.daily = scale.yuan(Budget.daily(remaining, d.days), false);
        d.percent = remaining == null ? "—" : Budget.percent(d.fraction);
        d.events = agenda;
        d.urgentDays = design.agendaUrgentDays;
        d.today = today;
        d.empty = agenda == null || agenda.isEmpty() ? ResearchAgenda.emptyMessage(context) : "";

        if (tier == WidgetSizeTier.S) art.small(d); else art.mid(d);
        String description = hidden ? "金额已隐藏" : "总资产 " + d.total
            + (showBanks ? "，总资产走势 " + d.trend.summary() : "")
            + investmentDescription("进取定投", d.growth, d.growthDelta, scale)
            + investmentDescription("稳健理财", d.stable, d.stableDelta, scale)
            + investmentDescription("活期宝", d.active, d.cashDelta, scale)
            + "，日预算 " + d.daily + "，剩余 " + d.days + " 天";
        return new WidgetPicture(typography.bitmap(), description, hidden);
    }

    private static void bindCompactAgenda(Context c, RemoteViews view, List<JSONObject> items,
                                          LocalDate today, PendingIntent openAgenda) {
        boolean has = items != null && !items.isEmpty();
        view.setViewVisibility(R.id.agenda_open, has ? android.view.View.VISIBLE : android.view.View.GONE);
        if (!has) return;
        JSONObject first = items.get(0);
        String key = ResearchAgenda.eventKey(first);
        Intent intent = new Intent(c, Settings.class).setAction(Settings.OPEN_AGENDA_ITEM)
            .setData(android.net.Uri.fromParts("ttfund-agenda", key, null)).putExtra(Settings.AGENDA_ITEM_KEY, key);
        view.setContentDescription(R.id.agenda_open, "科研日程，共 " + items.size() + " 项，" + ResearchAgenda.title(first));
        view.setOnClickPendingIntent(R.id.agenda_open, openAgenda);
        view.setOnClickPendingIntent(R.id.agenda_row_one,
            PendingIntent.getActivity(c, 92, intent, PendingIntent.FLAG_IMMUTABLE));
    }

    private static WidgetPicture compactArt(Context c, SharedPreferences config, JSONObject snapshot,
                                            Metrics.UiStatus st, WidgetDesign design,
                                            android.content.res.Resources res, boolean night,
                                            float aspect, int pixelWidth) {
        WidgetTypography art = new WidgetTypography(night,
            res.getFont(R.font.widget_label_regular), res.getFont(R.font.widget_label_semibold),
            res.getFont(R.font.widget_amount_semibold), WidgetSizeTier.S, aspect, pixelWidth,
            resolveColor(res, c, R.color.widget_canvas_bg), resolveColor(res, c, R.color.widget_card_bg),
            resolveColor(res, c, R.color.widget_agenda_bg));
        Palette palette = palette(c, night, res);
        Palette darkPalette = palette(c, true, nightResources(c));
        boolean hidden = config.getBoolean(AMOUNTS_HIDDEN, false);
        boolean showBank = config.getBoolean("showBankOnWidget", true);
        int stock = night ? 0xffF1F5F1 : 0xff17231E;
        int label = night ? 0xffE4ECE6 : 0xff34453D;
        int accent = night ? 0xffA4D5BE : 0xff38745D;
        int cardBg = resolveColor(res, c, R.color.widget_card_bg);
        StringBuilder description = new StringBuilder("天天基金资产");
        List<WidgetLayout.Module> modules = new ArrayList<>();
        modules.add(WidgetLayout.Module.ASSETS);
        modules.add(WidgetLayout.Module.SAVINGS);

        float bottom = 400;
        float width = (928 - 12) / 2;
        float left = 16;
        for (WidgetLayout.Module module : modules) {
            boolean assets = module == WidgetLayout.Module.ASSETS;
            int slot = assets ? 0 : 1;
            int metric = design.metrics[slot], color = design.colors[slot];
            boolean darkPanel = night || color == 5;
            int ink = darkPanel ? 0xffF0F5FC : label;
            art.panel(left, 13, left + width, bottom, 22, cardBg);
            Drawable background = color == 0 ? null : res.getDrawable(Metrics.BACKGROUNDS[color], null);
            if (background != null) art.upperPanel(left, width, bottom, background);
            String title = Metrics.shortLabel(BankMetrics.label(metric));
            String value = hidden ? MASK : BankMetrics.displayValue(c, snapshot, metric).replace(" 元", "");
            int sign = signOf(value);
            int valueInk = hidden || (sign != 9 && !value.startsWith("+") && !value.startsWith("-"))
                ? (darkPanel ? N_VALUE : stock)
                : valueColor(metric, value, darkPanel, darkPanel ? darkPalette : palette);
            if (metric == BankMetrics.MONTH_SAVE && sign == 1) {
                valueInk = night ? 0xffB8DFC9 : accent;
                if (!value.startsWith("+")) value = "+" + value;
            } else if (metric == BankMetrics.MONTH_SAVE && sign == -1) {
                valueInk = darkPanel ? darkPalette.down : palette.down;
            }
            if (assets) {
                String status = st.widgetTop == null ? "" : st.widgetTop;
                boolean failed = Metrics.ST_FAILED.equals(st.state);
                boolean synced = Metrics.ST_SUCCESS.equals(st.state) && !st.stale && !st.stamp.isEmpty();
                if (!st.configured) {
                    value = hidden ? MASK : Metrics.TXT_UNCONFIGURED_WIDGET;
                    status = "点击打开应用";
                } else if (st.stale && Metrics.ST_SUCCESS.equals(st.state)) {
                    status = "数据超过 24 小时";
                }
                int statusInk = failed ? (darkPanel ? darkPalette.up : palette.up)
                    : darkPanel ? 0xffC2D0C7 : 0xff56675E;
                art.compactHeader(left, width, bottom, title, ink, value, valueInk,
                    status, statusInk, "", 0, "", 0);
                if (!status.isEmpty()) description.append("，").append(status);
            } else {
                SavingsProgress progress = new SavingsProgress(
                    showBank && !hidden && st.configured ? BankMetrics.monthSaving(c, snapshot) : null,
                    savingGoal(config));
                String percent = hidden ? MASK : showBank ? progress.percent() : "已隐藏";
                int progressInk = progress.saved == null ? ink : progress.saved.signum() < 0
                    ? (darkPanel ? darkPalette.down : palette.down) : accent;
                art.compactSavings(left, width, bottom, title, ink, value, valueInk,
                    percent, progressInk, progress.fraction());
                if (!hidden) description.append("，攒钱进度 ").append(percent);
            }
            if (!hidden) description.append("，").append(title).append(" ").append(value);
            if (assets) art.separator(left + width + 6, bottom);
            left += width + 12;
        }
        art.privacy(label, hidden, false, 40);
        if (hidden) description.append("，金额已隐藏");
        return new WidgetPicture(art.bitmap(), description.toString(), hidden);
    }

    /** 攒钱目标（元），存在手机端，默认 20000；设置页可改。 */
    static int savingGoal(Context c) {
        return savingGoal(prefs(c));
    }

    /** 从传入的 SharedPreferences 读：populate 的兼容重载里 Context 可能为 null，
     *  走这条路不会再触发空指针导致整个 RemoteViews 更新失败。 */
    static int savingGoal(SharedPreferences p) {
        int goal = p.getInt("savingGoal", 20000);
        return goal > 0 ? goal : 20000;
    }

}



















