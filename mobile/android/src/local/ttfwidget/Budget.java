package local.ttfwidget;

import android.content.Context;
import android.content.SharedPreferences;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Locale;

/**
 * 本周预算口径（v2.8）。
 * 核心约定：本周预算剩余 = 中国银行余额，直接取短信/校准后的余额，不做「预算 − 支出」的减法，
 * 因此不需要记任何流水。收入与超支完全由用户手动填写，只用于展示，不参与剩余的计算。
 */
final class Budget {
    static final int DEFAULT_WEEKLY = 400;
    static final int DEFAULT_MONTHLY = 1600;

    static final String KEY_WEEKLY = "budgetWeekly";
    static final String KEY_MONTHLY = "budgetMonthly";
    static final String KEY_INCOME = "budgetMonthIncome";
    static final String KEY_OVERSPEND = "budgetMonthOverspend";

    private Budget() {}

    static int weekly(SharedPreferences p) {
        int v = p.getInt(KEY_WEEKLY, DEFAULT_WEEKLY);
        return v > 0 ? v : DEFAULT_WEEKLY;
    }

    static int monthly(SharedPreferences p) {
        int v = p.getInt(KEY_MONTHLY, DEFAULT_MONTHLY);
        return v > 0 ? v : DEFAULT_MONTHLY;
    }

    /** 本月收入（手动填写）；未填返回 null，界面上显示占位符而不是 0。 */
    static BigDecimal income(SharedPreferences p) {
        return AssetMath.num(p.getString(KEY_INCOME, ""));
    }

    /** 本月超支（手动填写）；未填返回 null。 */
    static BigDecimal overspend(SharedPreferences p) {
        return AssetMath.num(p.getString(KEY_OVERSPEND, ""));
    }

    /** 本周预算剩余 = 中国银行余额；没有录入返回 null。 */
    static BigDecimal remaining(Context c) {
        return AssetMath.num(BankMetrics.boc(c));
    }

    /** 本周剩余天数（含今天）：周一 7 天 … 周日 1 天。 */
    static int daysLeft(LocalDate today) {
        return Math.max(1, 8 - today.getDayOfWeek().getValue());
    }

    /** 后续每日可用 = 本周预算剩余 ÷ 本周剩余天数。 */
    static BigDecimal daily(BigDecimal remaining, int days) {
        if (remaining == null) return null;
        return remaining.divide(BigDecimal.valueOf(Math.max(1, days)), 2, RoundingMode.HALF_UP);
    }

    /** 推算已用额度：每周预算 - 中行余额；余额高于预算时以零显示。并非交易流水。 */
    static BigDecimal used(BigDecimal remaining, int weekly) {
        if (remaining == null || weekly <= 0) return null;
        return BigDecimal.valueOf(weekly).subtract(remaining).max(BigDecimal.ZERO);
    }

    /** 进度条用量比例，0 = 未使用，1 = 全部使用或超出；缺余额时返回 0，不伪造数据。 */
    static float usedFraction(BigDecimal remaining, int weekly) {
        if (remaining == null || weekly <= 0) return 0f;
        float f = 1f - fraction(remaining, weekly);
        return Math.max(0f, Math.min(1f, f));
    }

    /** 剩余额度占比 = 中行余额 ÷ 每周预算，夹在 0~1。 */
    static float fraction(BigDecimal remaining, int weekly) {
        if (remaining == null || weekly <= 0) return 0f;
        float f = remaining.floatValue() / weekly;
        return Math.max(0f, Math.min(1f, f));
    }

    static String percent(float fraction) {
        return String.format(Locale.CHINA, "%.1f%%", fraction * 100f);
    }
}
