package local.ttfwidget;

import android.content.SharedPreferences;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import org.json.JSONObject;

/**
 * 指标映射 + §6.2 唯一文案表 + §7.4 错误码映射 + 展示层状态派生。
 *
 * 本文件由前端独占；后端 Refresh 仅只读引用 KEYS 做 payload 校验，不得修改。
 * 这里所有的状态/文案派生都是「纯读 + 纯函数」，不写任何 SharedPreferences 事实源，
 * 供 Widget.render() 与 Settings.render() 共用，保证 H7「小组件与设置页同源」。
 * §7.5 冻结的 KEYS / LABELS / COLORS / BACKGROUNDS / SWATCHES 与 metric/color/value
 * 的签名和存在性均保持不变；19 个指标语义、字段名、Asia/Shanghai 时区不变。
 */
final class Metrics {

    // ===== §7.5 冻结：不得变更（顺序、取值、长度）=====
    static final String[] KEYS = {"totalAssetsExcludingAccumulatedGold","cashDailyProfit","fundDailyProfit","monthlyAssetChange","dailyProfit","lifetimeProfit","cashAssets","fundAssets","advisorAssets","premiumAssets","pensionAssets","goldAssets","profitCM","profitCY","profit3M","profit6M","profit1Y","profitMR","profitYR","fetchedAtUtc","monthlyNetFlow","cashProfitCM","fundProfitCM"};
    static final String[] LABELS = {"账户总资产","活期宝日收益","基金日收益","本月资产变动","今日日收益","开户来收益","活期宝余额","基金资产","投顾资产","高端理财资产","养老资产","黄金资产","本月收益","今年收益","近3月收益","近6月收益","近12月收益","月报收益","年报收益","采集时间","本月攒下","活期宝本月","基金本月"};
    static final String[] COLORS = {"原色","浅蓝","薄荷","杏橙","淡紫","深蓝"};
    static final int[] BACKGROUNDS = {R.drawable.tile_paper,R.drawable.tile_blue,R.drawable.tile_mint,R.drawable.tile_peach,R.drawable.tile_lavender,R.drawable.tile_ink};
    static final int[] SWATCHES = {0xffF4F5F7,0xffDFEDFF,0xffDDF5EA,0xffFFE7D8,0xffECE6FF,0xff233248};

    // ===== §6.2 唯一文案表（前端独占维护；后端只写 errorCode）=====
    static final String TXT_UNCONFIGURED_WIDGET = "尚未连接，点此设置";
    static final String TXT_UNCONFIGURED_PAGE   = "点击连接设置，接入电脑快照";
    static final String TXT_IDLE                = "等待首次同步";
    static final String TXT_SYNCING             = "正在刷新…";
    static final String TXT_SYNCING_SUB         = "正在从电脑获取最新快照";
    static final String TXT_SUCCESS             = "已同步";
    static final String TXT_STALE_WIDGET        = "数据可能已过期";
    static final String TXT_STALE_PAGE          = "已同步 · 数据已超过 24 小时未更新";
    static final String TXT_FAILED_WIDGET       = "同步失败，点此查看";
    static final String TXT_KEEP_LAST           = "已保留上次数据";
    static final String TXT_NO_DATA             = "暂无数据";
    static final String TXT_UNKNOWN             = "—";     // 获取失败/无数据
    static final String TXT_PENDING             = "待更新";  // 尚未公布
    static final String TXT_NO_BASELINE         = "本月暂无月初记录";
    static final String TXT_NO_TODAY            = "今日数据未更新";
    static final String TXT_RETRY               = "重试";
    static final String TXT_GO_SETUP            = "去连接设置";
    static final String TXT_ERR_URL             = "请输入完整 HTTPS 资产页地址";
    static final String TXT_ERR_PASSWORD        = "请输入只读密码";

    // ===== v1.13 顶部并列行专用极简文案（宽度上限：约 4 个汉字或「3 汉字 + 时:分」）=====
    static final String TOP_SUCCESS             = "已同步";
    static final String TOP_STALE               = "已过期";
    static final String TOP_FAILED              = "同步失败";
    static final String TOP_IDLE                = "等待同步";

    // ===== §7.4 状态机取值集合（闭合，不得自行扩充）=====
    static final String ST_UNCONFIGURED = "UNCONFIGURED";
    static final String ST_IDLE         = "IDLE";
    static final String ST_SYNCING      = "SYNCING";
    static final String ST_SUCCESS      = "SUCCESS";
    static final String ST_FAILED       = "FAILED";

    // 恢复动作（§7.4 映射表「恢复动作」列）：0=无 / 1=重试 / 2=去连接设置
    static final int ACTION_NONE = 0, ACTION_RETRY = 1, ACTION_SETUP = 2;

    // ===== §7.4 十二个 syncErrorCode =====
    static final String EC_OK = "OK", EC_NO_CONFIG = "NO_CONFIG", EC_AUTH = "AUTH_FAILED",
        EC_NOT_FOUND = "NOT_FOUND", EC_SERVER = "SERVER_ERROR", EC_TIMEOUT = "TIMEOUT",
        EC_NETWORK = "NETWORK_UNAVAILABLE", EC_TLS = "TLS_ERROR", EC_REDIRECT = "REDIRECT",
        EC_BAD_PAYLOAD = "BAD_PAYLOAD", EC_INTERRUPTED = "INTERRUPTED",
        EC_CONFIG_CHANGED = "CONFIG_CHANGED";

    // ===== §7.5 冻结：metric / color 签名不变 =====
    /** v1.17 槽位默认指标：0 总资产 / 1 活期宝日收益 / 2 基金日收益 / 3 本月收益 / 4 本月转入 */
    // v1.48：总资产（基金+两张卡）/ 本月攒下（月末基线）/ 中行·建行双列余额
    static final int[] DEFAULT_METRIC = {
        BankMetrics.ALL_TOTAL, BankMetrics.MONTH_SAVE, BankMetrics.DUAL_BANK
    };
    static final int SLOTS = 3;

    static int defaultMetric(int slot) {
        return DEFAULT_METRIC[Math.max(0, Math.min(SLOTS - 1, slot))];
    }

    static int metric(SharedPreferences p, int slot) {
        return Math.max(0, Math.min(BankMetrics.count() - 1, p.getInt("metric" + slot, defaultMetric(slot))));
    }

    /**
     * v1.17 一次性迁移：布局从「四槽」变「五槽」，底部拆成 本月收益 | 本月转入。
     * 只在首次升级后执行一次，用户之后自己选过的指标不再覆盖。
     */
    static void migrate(SharedPreferences p) {
        SharedPreferences.Editor e = p.edit();
        boolean dirty = false;
        // v1.48：桌面改为「总资产（含两卡）/ 本月攒下（上月末基线）/ 中行·建行双列」，
        // 已装用户手机上存着旧的 metric0/1/2，必须强制重排一次，且默认允许桌面显示银行卡。
        if (!p.getBoolean("layoutV6", false)) {
            for (int i = 0; i < SLOTS; i++) e.putInt("metric" + i, DEFAULT_METRIC[i]);
            e.putBoolean("layoutV6", true);
            e.apply();
            return;
        }
        // v1.23：布局改为「资产 / 本月转入 / 活期宝+基金本月收益」，四槽重排一次
        // v1.27：收成三排——总资产 / 本月攒下（含饼图）/ 活期宝余额
        if (!p.getBoolean("layoutV5", false)) {
            for (int i = 0; i < SLOTS; i++) e.putInt("metric" + i, DEFAULT_METRIC[i]);
            e.putBoolean("layoutV5", true).putBoolean("layoutV4", true).putBoolean("layoutV3", true)
                .putBoolean("layoutV2", true).putBoolean("slot3Fixed", true);
            e.apply();
            return;
        }
        if (!p.getBoolean("layoutV4", false)) {
            for (int i = 0; i < SLOTS; i++) e.putInt("metric" + i, DEFAULT_METRIC[i]);
            e.putBoolean("layoutV4", true).putBoolean("layoutV3", true)
                .putBoolean("layoutV2", true).putBoolean("slot3Fixed", true);
            e.apply();
            return;
        }
        if (!p.getBoolean("layoutV3", false)) {
            for (int i = 0; i < SLOTS; i++) e.putInt("metric" + i, DEFAULT_METRIC[i]);
            e.putBoolean("layoutV3", true).putBoolean("layoutV2", true).putBoolean("slot3Fixed", true);
            e.apply();
            return;
        }
        if (!p.getBoolean("layoutV2", false)) {
            if (!p.contains("metric3")) { e.putInt("metric3", DEFAULT_METRIC[3]); dirty = true; }
            e.putBoolean("layoutV2", true); dirty = true;
        }
        // v1.21 修补：旧默认把底部左槽写成「本月资产变动」(index 3)，导致升级后还停在旧指标上。
        // 只纠正「正好是旧默认值」的情况，用户自己选过的不动。
        if (!p.getBoolean("slot3Fixed", false)) {
            if (p.getInt("metric3", -1) == 3) e.putInt("metric3", DEFAULT_METRIC[3]);
            e.putBoolean("slot3Fixed", true); dirty = true;
        }
        if (dirty) e.apply();
    }
    static int color(SharedPreferences p, int slot) {
        return Math.max(0, Math.min(COLORS.length - 1, p.getInt("color" + slot, 0)));
    }

    /**
     * 长标签缩短映射（§6.3）：仅小组件展示层缩短，不改 KEYS / LABELS，
     * 避免 10sp 标签在 2x2 槽位里被 ellipsize 截断。
     * 注：「活期宝日收益」按定稿明示例子保持不缩短。
     */
    static String shortLabel(String label) {
        if (label == null) return "";
        switch (label) {
            case "高端理财资产": return "高端理财";
            case "本月资产变动": return "本月变动";
            case "活期宝余额": return "活期宝余额";
            case "活期宝本月": return "活期宝本月";
            case "基金本月": return "基金本月";
            case "近12月收益":  return "近12月";
            case "开户来收益":   return "开户收益";
            case "总资产（基金+银行卡）": return "账户总资产";
            case "本月攒下（月末基线）": return "本月攒下";
            case "中行/建行余额": return "银行卡余额";
            case "中国银行余额": return "中行余额";
            case "建设银行余额": return "建行余额";
            default:             return label;
        }
    }

    // ===== P0-03 逐字段隔离：单项取值失败互不影响 =====
    static String safeValue(JSONObject j, int index) {
        try { return value(j, index); }
        catch (Exception e) { return TXT_NO_DATA; }
    }

    /** §7.5 冻结签名；文案按 §6.2 统一，单项缺失/解析失败只降级自身。 */
    static String value(JSONObject j, int index) {
        LocalDate today = LocalDate.now(Widget.ZONE);
        if (index == 3 && !today.withDayOfMonth(1).toString().equals(j.optString("monthAssetBaselineDate")))
            return TXT_UNKNOWN;                     // 基线不是月初 → 本月变动不可知
        if (index == 20) {
            // 本月攒下：金额两位小数，不带「+」（不是涨跌），负值保留「-」
            if (j.isNull(KEYS[index]) || !j.has(KEYS[index])) return TXT_UNKNOWN;
            try {
                java.math.BigDecimal saved = new java.math.BigDecimal(j.getString(KEYS[index]));
                // 动态小数位：先按两位小数排，字符数超过 8 就退回整数，保证字号不被挤小
                String two = String.format(java.util.Locale.CHINA,
                    saved.signum() < 0 ? "-%,.2f" : "%,.2f", saved);
                if (two.length() <= 8) return two;
                return String.format(java.util.Locale.CHINA,
                    saved.signum() < 0 ? "-%,.0f" : "%,.0f", saved);
            } catch (Exception e) { return TXT_UNKNOWN; }
        }
        if ((index == 21 || index == 22) && (j.isNull(KEYS[index]) || !j.has(KEYS[index])))
            return TXT_UNKNOWN;                     // 收益拆分为空 → 「—」
        if (index == 4 && !today.toString().equals(j.optString("dailyProfitDate")))
            return TXT_NO_TODAY;                    // 原「待更新」→ 统一
        if (index == 19) {
            try { return stampOf(j.getString(KEYS[index])); }
            catch (Exception e) { return TXT_UNKNOWN; }
        }
        return Widget.amount(j, KEYS[index], (index >= 1 && index <= 5) || index >= 12);
    }

    // ===== 时间工具（Asia/Shanghai；UTC ISO 多格式容错）=====
    private static final DateTimeFormatter STAMP_FMT = DateTimeFormatter.ofPattern("MM-dd HH:mm");

    /** 采集时间：UTC ISO → 北京时间 MM-dd HH:mm；解析失败由调用方逐项降级。 */
    static String stampOf(String utcIso) {
        return OffsetDateTime.parse(utcIso).atZoneSameInstant(Widget.ZONE).format(STAMP_FMT);
    }
    static long utcMillis(String iso) {
        if (iso == null || iso.isEmpty()) return 0L;
        try { return Instant.parse(iso).toEpochMilli(); } catch (Exception ignored) {}
        try { return OffsetDateTime.parse(iso).toInstant().toEpochMilli(); } catch (Exception ignored) {}
        try { return LocalDateTime.parse(iso).atZone(ZoneOffset.UTC).toInstant().toEpochMilli(); }
        catch (Exception ignored) {}
        return 0L;
    }
    static String nowUtcIso() { return Instant.now().toString(); }

    // ===== §7.4 错误码 → 归因文案 / 恢复动作 =====
    static String errorMessage(String code) {
        if (code == null) code = "";
        switch (code) {
            case EC_OK:             return TXT_SUCCESS;
            case EC_NO_CONFIG:      return TXT_UNCONFIGURED_PAGE;
            case EC_AUTH:           return "只读密码不正确";
            case EC_NOT_FOUND:      return "快照地址不存在，请检查电脑端隧道地址";
            case EC_SERVER:         return "电脑端数据暂不可用，请稍后重试";
            case EC_TIMEOUT:        return "连接超时，请检查电脑是否在线";
            case EC_NETWORK:        return "手机无法连接网络，请检查网络后重试";
            case EC_TLS:            return "安全连接失败，请核对隧道地址";
            case EC_REDIRECT:       return "地址发生跳转，请核对隧道地址";
            case EC_BAD_PAYLOAD:    return "数据格式异常，已保留上次数据";
            case EC_INTERRUPTED:    return "同步被中断，点击刷新重试";
            case EC_CONFIG_CHANGED: return "配置已更新，正在重新同步…";
            default:                return "同步失败，请重试";
        }
    }
    static int errorAction(String code) {
        if (code == null) code = "";
        switch (code) {
            case EC_NO_CONFIG: case EC_AUTH: case EC_NOT_FOUND: case EC_TLS: case EC_REDIRECT:
                return ACTION_SETUP;
            case EC_SERVER: case EC_TIMEOUT: case EC_NETWORK: case EC_BAD_PAYLOAD:
            case EC_INTERRUPTED: case EC_CONFIG_CHANGED:
                return ACTION_RETRY;
            default:
                return ACTION_NONE;
        }
    }

    // ===== 展示层派生状态（STALE_UI 等均不落库；Widget / Settings 同源）=====
    static final class UiStatus {
        boolean configured;      // url + password 齐备
        boolean syncing;         // SYNCING（按钮禁用 + 进度）
        boolean stale;           // UI 派生：lastSuccessAtUtc / fetchedAtUtc 距今 > 24h
        String state;            // 归一化后的 syncState
        String code;             // syncErrorCode
        String stamp;            // 采集时间 "MM-dd HH:mm"，解析失败为 ""
        String widgetBar;        // 小组件状态条文案（完整，作无障碍描述使用）
        String widgetTop;        // 小组件顶部紧凑文案（与「目前资产」并列，省略日期只留时:分）
        String clock;            // 采集时间只取 "HH:mm"，供顶部行拼接
        String pageMain;         // 设置页置顶条主文案（归因 / 状态）
        String pageSub;          // 设置页置顶条副文案（恢复动作说明 / 采集时间 / 保留数据）
        String pageActionText;   // 恢复动作按钮文案（"" 表示隐藏）
        int action;              // ACTION_*
        String a11y;             // 状态条 contentDescription
    }

    static UiStatus uiStatus(SharedPreferences p) {
        UiStatus u = new UiStatus();
        String url = p.getString("url", "");
        String secret = p.getString("password", "");
        u.configured = p.getBoolean(WorkbenchConnection.ACTIVE, false)
            || (p.contains("url") && !url.isEmpty() && !secret.isEmpty());

        // 事实源为 syncState；syncStatus 仅作旧安装升级的兼容回退，不作事实源
        String s = p.getString("syncState", "");
        if (s.isEmpty()) {
            String legacy = p.getString("syncStatus", "");
            if (legacy.contains("正在刷新")) s = ST_SYNCING;
            else if (legacy.contains("已同步")) s = ST_SUCCESS;
            else if (!u.configured) s = ST_UNCONFIGURED;
            else s = ST_IDLE;
        }
        u.state = s;
        u.code = p.getString("syncErrorCode", "");
        u.syncing = ST_SYNCING.equals(s);

        JSONObject snap = new JSONObject();
        try { snap = new JSONObject(p.getString("snapshot", "")); } catch (Exception ignored) {}
        // 采集时间：解析失败该项单独降级为空，绝不影响其它字段（P0-03）
        u.stamp = "";
        try { u.stamp = stampOf(snap.getString("fetchedAtUtc")); } catch (Exception ignored) {}

        // STALE_UI：now - lastSuccessAtUtc > 24h；缺失回退 fetchedAtUtc；都无则不强标陈旧
        long base = utcMillis(p.getString("lastSuccessAtUtc", ""));
        if (base == 0L) { try { base = utcMillis(snap.getString("fetchedAtUtc")); } catch (Exception ignored) {} }
        u.stale = base > 0L && (System.currentTimeMillis() - base) > 24L * 3600_000L;

        boolean success = ST_SUCCESS.equals(s);
        boolean failed = ST_FAILED.equals(s);

        if (!u.configured) {
            u.widgetBar = TXT_UNCONFIGURED_WIDGET;
            u.pageMain = TXT_UNCONFIGURED_PAGE;
            u.pageSub = "";
            u.action = ACTION_SETUP;
            u.pageActionText = TXT_GO_SETUP;
        } else if (u.syncing) {
            u.widgetBar = TXT_SYNCING;
            u.pageMain = TXT_SYNCING;
            u.pageSub = TXT_SYNCING_SUB;
            u.action = ACTION_NONE;
            u.pageActionText = "";
        } else if (success) {
            String time = u.stamp.isEmpty() ? "" : " · " + u.stamp;
            u.widgetBar = u.stale ? TXT_STALE_WIDGET + time : TXT_SUCCESS + time;
            u.pageMain = u.stale ? TXT_STALE_PAGE : TXT_SUCCESS;
            u.pageSub = (u.stamp.isEmpty() ? "采集时间暂不可用" : "采集时间 " + u.stamp)
                + "（北京时间）" + (u.stale ? " · 数据已超过 24 小时未更新" : "");
            u.action = ACTION_NONE;
            u.pageActionText = "";
        } else if (failed) {
            u.widgetBar = TXT_FAILED_WIDGET;
            u.pageMain = errorMessage(u.code);
            String kept = TXT_KEEP_LAST;                       // ③ 上次数据保留
            if (u.stale) kept += " · 数据可能已过期";
            if (!u.stamp.isEmpty()) kept += " · 采集时间 " + u.stamp + "（北京时间）";
            u.pageSub = kept;
            u.action = errorAction(u.code);                     // ② 恢复动作
            u.pageActionText = u.action == ACTION_SETUP ? TXT_GO_SETUP
                : u.action == ACTION_RETRY ? TXT_RETRY : TXT_RETRY;
        } else { // IDLE / UNCONFIGURED 已配置特例 / 其它
            u.widgetBar = TXT_IDLE;
            u.pageMain = TXT_IDLE;
            u.pageSub = "";
            u.action = ACTION_NONE;
            u.pageActionText = "";
        }
        u.a11y = "同步状态：" + u.widgetBar;

        // ===== v1.13 顶部并列行：紧凑到能塞进「目前资产」右侧，只留时:分 =====
        int sp = u.stamp.indexOf(' ');
        u.clock = sp > 0 ? u.stamp.substring(sp + 1) : u.stamp;
        if (!u.configured) {
            u.widgetTop = "";                       // 空态引导由 value0 承担，顶部不重复
        } else if (u.syncing) {
            u.widgetTop = TXT_SYNCING;              // 「正在刷新…」
        } else if (success) {
            // 更新于 01:25；跨日（含保留旧数据）显示日期，避免把同步时间当成收益日期
            String todayMd = LocalDate.now(Widget.ZONE).format(DateTimeFormatter.ofPattern("MM-dd"));
            boolean sameDay = !u.stamp.isEmpty() && u.stamp.startsWith(todayMd);
            u.widgetTop = "更新于 " + (u.stamp.isEmpty() ? TXT_UNKNOWN : (sameDay ? u.clock : u.stamp));
        } else if (failed) {
            u.widgetTop = TOP_FAILED;
        } else {
            u.widgetTop = TOP_IDLE;
        }
        return u;
    }
}

