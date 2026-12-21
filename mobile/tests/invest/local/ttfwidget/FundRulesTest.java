package local.ttfwidget;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.List;

/** 投资分组规则的纯 JDK 回归：默认归类、标签循环、组内求和。 */
public final class FundRulesTest {
    private static int checks = 0;

    public static void main(String[] args) {
        expect("西部利得新动力混合A", FundRules.STABLE);
        expect("中银添利债券A", FundRules.STABLE);
        expect("东方红稳健精选混合", FundRules.STABLE);
        expect("广发成长一年混合A", FundRules.EXCLUDED);
        expect("广发成长领航一年持有混合A", FundRules.EXCLUDED);
        expect("广发纳斯达克100ETF联接人民币(QDII)A", FundRules.GROWTH);
        expect("易方达沪深300ETF联接A", FundRules.GROWTH);
        expect("易方达蓝筹精选混合", FundRules.GROWTH);
        expect("华夏中证500ETF联接", FundRules.GROWTH);
        expect(null, FundRules.GROWTH);

        // 「广发成长一年」优先于稳健判定，避免同时命中时被归错组。
        expect("广发成长一年持有期混合", FundRules.EXCLUDED);

        check(FundRules.STABLE, FundRules.nextTag(FundRules.GROWTH), "进取→稳健");
        check(FundRules.EXCLUDED, FundRules.nextTag(FundRules.STABLE), "稳健→不计入");
        check(FundRules.GROWTH, FundRules.nextTag(FundRules.EXCLUDED), "不计入→进取");

        check("稳健", FundRules.label(FundRules.STABLE), "稳健标签");
        check("不计入", FundRules.label(FundRules.EXCLUDED), "不计入标签");
        check("进取", FundRules.label(FundRules.GROWTH), "进取标签");

        List<BigDecimal> values = Arrays.asList(
            new BigDecimal("12000.00"), new BigDecimal("3000.00"), null, new BigDecimal("500.00"));
        List<String> tags = Arrays.asList(
            FundRules.GROWTH, FundRules.STABLE, FundRules.GROWTH, FundRules.STABLE);
        check(new BigDecimal("12000.00"), FundRules.sum(values, tags, FundRules.GROWTH), "进取求和");
        check(new BigDecimal("3500.00"), FundRules.sum(values, tags, FundRules.STABLE), "稳健求和");
        check(BigDecimal.ZERO, FundRules.sum(values, tags, FundRules.EXCLUDED), "空组为 0");

        System.out.println("FundRules: " + checks + " checks passed");
    }

    private static void expect(String name, String expected) {
        check(expected, FundRules.defaultTag(name), "默认归类 " + name);
    }

    private static void check(Object expected, Object actual, String what) {
        checks++;
        if (expected instanceof BigDecimal) {
            if (((BigDecimal) expected).compareTo((BigDecimal) actual) != 0)
                throw new AssertionError(what + "：期望 " + expected + "，实际 " + actual);
            return;
        }
        if (expected == null ? actual != null : !expected.equals(actual))
            throw new AssertionError(what + "：期望 " + expected + "，实际 " + actual);
    }
}
