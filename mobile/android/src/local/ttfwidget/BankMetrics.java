package local.ttfwidget;

import android.content.Context;
import android.content.SharedPreferences;
import java.math.BigDecimal;
import java.util.List;
import org.json.JSONObject;

/**
 * 附加资产指标。原有 23 个天天基金指标与 snapshot.json 协议保持不变，
 * 新增指标从 23 起追加，避免用户已保存的槽位索引错位。
 */
final class BankMetrics {
    static final int BANK = Metrics.KEYS.length;        // 23 银行卡余额（已录入）
    static final int COMBINED = BANK + 1;              // 24 已录入资产合计
    static final int BOC = BANK + 2;                   // 25 中国银行余额
    static final int CCB = BOC + 1;                    // 26 建设银行余额
    static final int ALL_TOTAL = BOC + 2;              // 27 总资产（基金+中行+建行）
    static final int MONTH_SAVE = BOC + 3;             // 28 本月攒下（月末基线）
    static final int DUAL_BANK = BOC + 4;              // 29 中行/建行双列

    private static final String[] EXTRA = {
        "银行卡余额（已录入）", "已录入资产合计", "中国银行余额", "建设银行余额",
        "总资产（基金+银行卡）", "本月攒下（月末基线）", "中行/建行余额"
    };

    static int count() { return Metrics.KEYS.length + EXTRA.length; }
    static String[] labels() {
        String[] arr = new String[count()];
        System.arraycopy(Metrics.LABELS, 0, arr, 0, Metrics.LABELS.length);
        System.arraycopy(EXTRA, 0, arr, Metrics.LABELS.length, EXTRA.length);
        return arr;
    }
    static String label(int idx) { return idx < Metrics.LABELS.length ? Metrics.LABELS[idx] : EXTRA[idx - BANK]; }

    /** 快照里的天天基金总资产（字段名沿用 KEYS[0]）。 */
    static String fundRaw(JSONObject snapshot) {
        if (snapshot == null) return null;
        try {
            if (snapshot.isNull(Metrics.KEYS[0])) return null;
            return snapshot.getString(Metrics.KEYS[0]);
        } catch (Exception e) { return null; }
    }

    /** 中行 / 建行余额；同银行多张卡累加；没录入返回 null。 */
    static String boc(Context c) { return card(c, 1); }
    static String ccb(Context c) { return card(c, 2); }
    private static String card(Context c, int kind) {
        try {
            BigDecimal sum = BigDecimal.ZERO;
            boolean found = false;
            for (BankStore.Account a : BankStore.all(c)) {
                if (AssetMath.bankKind(a.bank) != kind) continue;
                sum = sum.add(new BigDecimal(a.balance));
                found = true;
            }
            return found ? sum.toPlainString() : null;
        } catch (Exception e) { return null; }
    }

    /** 总资产 = 基金总资产 + 中行 + 建行。 */
    static BigDecimal currentTotal(Context c, JSONObject snapshot) {
        return AssetMath.total(fundRaw(snapshot), boc(c), ccb(c));
    }

    /** 本月攒下 = 当前总资产 − 上个月最后一天总资产。 */
    static BigDecimal monthSaving(Context c, JSONObject snapshot) {
        return AssetMath.monthSaving(fundRaw(snapshot), boc(c), ccb(c),
            AssetHistory.lastMonthEnd(c, System.currentTimeMillis()));
    }

    static String displayValue(Context c, JSONObject snapshot, int idx) {
        if (idx < BANK) return Metrics.safeValue(snapshot, idx);
        if (!Widget.prefs(c).getBoolean("showBankOnWidget", true)) return "已隐藏";
        // 这些索引由 Metrics.KEYS.length 推导，不是编译期常量，不能用 switch case。
        if (idx == ALL_TOTAL) {
            BigDecimal t = currentTotal(c, snapshot);
            return t == null ? "待同步基金" : AssetMath.fmt(t);
        }
        if (idx == MONTH_SAVE) {
            BigDecimal s = monthSaving(c, snapshot);
            return s != null ? AssetMath.signed(s)
                : AssetMath.num(fundRaw(snapshot)) == null ? "待同步基金" : "待设上月末";
        }
        if (idx == DUAL_BANK) {
            String b = boc(c), j = ccb(c);
            return "中行 " + (b == null ? "—" : AssetMath.fmt(AssetMath.num(b)))
                 + " / 建行 " + (j == null ? "—" : AssetMath.fmt(AssetMath.num(j)));
        }
        try {
            List<BankStore.Account> accounts = BankStore.all(c);
            if (accounts.isEmpty()) return "待录入";
            BigDecimal bankTotal = BankStore.total(accounts);
            if (idx == BANK) return BankStore.fmt(bankTotal);
            if (idx == BOC) {
                String v = boc(c);
                return v == null ? "待录入" : BankStore.fmt(AssetMath.num(v));
            }
            if (idx == CCB) {
                String v = ccb(c);
                return v == null ? "待录入" : BankStore.fmt(AssetMath.num(v));
            }
            String fund = fundRaw(snapshot);
            if (fund == null) return "待同步基金";
            return BankStore.fmt(new BigDecimal(fund).add(bankTotal));
        } catch (Exception e) { return "读取失败"; }
    }

    static String status(Context c) {
        try {
            List<BankStore.Account> accounts = BankStore.all(c);
            if (accounts.isEmpty()) return "暂无银行卡余额，请扫描银行短信或手动校准";
            long now = System.currentTimeMillis();
            int old = 0;
            for (BankStore.Account a : accounts) if (BankStore.isStale(a, now)) old++;
            boolean pending = c.getSharedPreferences("bank_flags", 0).getBoolean("boc_pending", false);
            String v = "已录入 " + accounts.size() + " 张 · " + (old > 0 ? old + " 张超过24小时" : "最近24小时有记录");
            if (pending) v += " · 中国银行待核实";
            if (c.getSharedPreferences("bank_flags", 0).getBoolean("boc_ambiguous", false)) v += " · 同分钟交易需校准";
            SharedPreferences cfg = Widget.prefs(c);
            long noticeAt = cfg.getLong("bankNoticeAt", 0L);
            if (noticeAt > 0L) {
                String hhmm = new java.text.SimpleDateFormat("HH:mm", java.util.Locale.CHINA)
                    .format(new java.util.Date(noticeAt));
                v += " · " + hhmm + " 读取短信：" + cfg.getString("bankNoticeNote", "");
            }
            BigDecimal base = AssetMath.num(AssetHistory.lastMonthEnd(c, now));
            v += base == null ? " · 上月末基线未设置" : " · 上月末基线 " + AssetMath.fmt(base);
            return v + "（非实时余额）";
        } catch (Exception e) { return "银行卡本地加密数据读取失败（未覆盖旧数据）"; }
    }
}

