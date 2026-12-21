package local.ttfwidget;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;

/** 资产口径纯计算（不依赖 Android，便于 JDK 回归测试）。 */
final class AssetMath {
    private static final int MAX_AMOUNT_LENGTH = 64;

    private AssetMath() {}

    /** 1=中行 2=建行 0=其它 */
    static int bankKind(String bank) {
        if (bank == null) return 0;
        if (bank.contains("中国银行") || bank.contains("中行")
                || bank.equalsIgnoreCase("BOC")) return 1;
        if (bank.contains("建设银行") || bank.contains("建行")
                || bank.equalsIgnoreCase("CCB")) return 2;
        return 0;
    }

    static String bankAccountKey(String bank, String tail) {
        int kind = bankKind(bank);
        return (kind == 0 ? bank : Integer.toString(kind)) + "#" + tail;
    }

    static boolean olderBalance(long incomingAt, boolean incomingSms, long savedAt, boolean savedSms) {
        return incomingAt < savedAt || (incomingAt == savedAt && incomingSms && !savedSms);
    }

    /** 金额解析统一降级入口：异常/超长/科学计数一律返回 null，绝不把脏值当成 0 参与合计。 */
    static BigDecimal num(String s) {
        if (s == null) return null;
        String text = s.replace(",", "").replace("元", "").trim();
        if (text.isEmpty() || text.length() > MAX_AMOUNT_LENGTH) return null;
        // 科学计数法在金额口径中含义不明确，按缺失处理；普通十进制仍正常解析。
        if (text.indexOf('e') >= 0 || text.indexOf('E') >= 0) return null;
        try { return new BigDecimal(text); }
        catch (RuntimeException e) { return null; }
    }

    /**
     * D6：快照地址归一化。兼容历史配置里已带路径/已带文件名的 URL，避免
     * 拼出 ".../snapshot.jsonsnapshot.json" 或 ".../dirsnapshot.json"。
     */
    static String snapshotUrl(String base) {
        if (base == null || base.trim().isEmpty()) return "snapshot.json";
        String value = base.trim();
        if (value.endsWith("/snapshot.json")) return value;
        return (value.endsWith("/") ? value : value + "/") + "snapshot.json";
    }

    static String snapshotTotal(Object value) {
        if (!(value instanceof Number) && !(value instanceof String)) return null;
        String text = value.toString().trim();
        if (text.length() > MAX_AMOUNT_LENGTH) return null;
        try {
            BigDecimal amount = new BigDecimal(text);
            int fractionDigits = Math.max(0, amount.scale());
            long integerDigits = Math.max(1L, (long) amount.precision() - amount.scale());
            long length = integerDigits + fractionDigits + (fractionDigits > 0 ? 1 : 0)
                + (amount.signum() < 0 ? 1 : 0);
            return length <= MAX_AMOUNT_LENGTH ? amount.toPlainString() : null;
        } catch (NumberFormatException ignored) {
            return null;
        }
    }

    /** 总资产 = 天天基金总资产 + 中行余额 + 建行余额；缺卡按 0，基金缺失返回 null。 */
    static BigDecimal total(String fund, String boc, String ccb) {
        BigDecimal f = num(fund);
        if (f == null) return null;
        BigDecimal sum = f;
        BigDecimal b = num(boc), c = num(ccb);
        if (b != null) sum = sum.add(b);
        if (c != null) sum = sum.add(c);
        return sum;
    }

    /** 本月攒下 = 当前总资产 − 上个月最后一天的总资产；没有基线返回 null（不显示为 0）。 */
    static BigDecimal monthSaving(String fund, String boc, String ccb, String lastMonthEnd) {
        BigDecimal now = total(fund, boc, ccb);
        BigDecimal base = num(lastMonthEnd);
        if (now == null || base == null) return null;
        return now.subtract(base);
    }

    static String fmt(BigDecimal v) {
        if (v == null) return "—";
        return String.format(Locale.CHINA, "%,.2f", v.setScale(2, RoundingMode.HALF_UP));
    }

    static String yuan(BigDecimal value, boolean signed) {
        if (value == null) return "—";
        String sign = value.signum() < 0 ? "-" : value.signum() > 0 && signed ? "+" : "";
        return sign + "¥" + fmt(value.abs());
    }

    /** 桌面并排显示时按「元」取整，少占字符，字号才能放大；App 内仍显示到分。 */
    static String fmtInt(BigDecimal v) {
        if (v == null) return "—";
        return String.format(Locale.CHINA, "%,.0f", v.setScale(0, RoundingMode.HALF_UP));
    }

    /** 负数保留「-」，正数不加「+」；颜色由 Widget.valueColor 按数值决定。 */
    static String signed(BigDecimal v) {
        if (v == null) return "—";
        return v.signum() < 0 ? "-" + fmt(v.abs()) : fmt(v);
    }
}
