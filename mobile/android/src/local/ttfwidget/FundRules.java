package local.ttfwidget;

import java.math.BigDecimal;
import java.util.List;

/**
 * 投资分组的纯规则：不依赖 Android、不依赖 JSON，便于用普通 JDK 做回归测试。
 *
 * <p>「哪只基金算稳健」是用户自己的分类，接口不提供。这里给出可改的默认关键词规则，
 * 用户在手机上逐个改写后存成覆盖值，覆盖优先于规则。</p>
 */
final class FundRules {
    static final String GROWTH = "growth";
    static final String STABLE = "stable";
    static final String EXCLUDED = "excluded";

    /** 名称命中即默认归为稳健。 */
    private static final String[] STABLE_HINTS = {"西部利得", "中银添利", "东方红稳健"};
    /** 名称命中即默认不计入（例如到期准备卖出）。兼容「广发成长一年」「广发成长领航一年」两种叫法。 */
    private static final String[] EXCLUDED_HINTS = {"广发成长领航", "广发成长一年"};

    private FundRules() {}

    static String defaultTag(String name) {
        if (name == null) return GROWTH;
        for (String hint : EXCLUDED_HINTS) if (name.contains(hint)) return EXCLUDED;
        for (String hint : STABLE_HINTS) if (name.contains(hint)) return STABLE;
        return GROWTH;
    }

    static boolean valid(String tag) {
        return GROWTH.equals(tag) || STABLE.equals(tag) || EXCLUDED.equals(tag);
    }

    /** 进取 → 稳健 → 不计入 → 进取。 */
    static String nextTag(String tag) {
        if (GROWTH.equals(tag)) return STABLE;
        if (STABLE.equals(tag)) return EXCLUDED;
        return GROWTH;
    }

    static String label(String tag) {
        return STABLE.equals(tag) ? "稳健" : EXCLUDED.equals(tag) ? "不计入" : "进取";
    }

    /** 组内求和；空组返回 0，null 金额跳过。 */
    static BigDecimal sum(List<BigDecimal> values, List<String> tags, String group) {
        BigDecimal sum = BigDecimal.ZERO;
        for (int i = 0; i < values.size(); i++) {
            if (!group.equals(tags.get(i))) continue;
            BigDecimal value = values.get(i);
            if (value != null) sum = sum.add(value);
        }
        return sum;
    }
}
