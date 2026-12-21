package local.ttfwidget;

import java.math.BigDecimal;

public final class WidgetAmountScaleTest {
    public static void main(String[] args) {
        BigDecimal amount = new BigDecimal("123.45");
        equal("¥123.45", WidgetAmountScale.fromStored(null).yuan(amount, false));
        equal("¥123.45", WidgetAmountScale.fromStored("invalid").yuan(amount, false));
        equal(false, WidgetAmountScale.parse("1.00").enabled());

        WidgetAmountScale ten = WidgetAmountScale.parse("10");
        equal("¥1,234.50", ten.yuan(amount, false));
        equal("+¥12.50", ten.yuan(new BigDecimal("1.25"), true));
        equal("-¥12.50", ten.yuan(new BigDecimal("-1.25"), true));
        equal("—", ten.yuan(null, false));
        equal("123.45", amount.toPlainString());

        WidgetAmountScale fractional = WidgetAmountScale.parse(" .5 ");
        equal("0.5", fractional.value());
        equal("¥61.73", fractional.yuan(amount, false));
        equal("¥0.00", fractional.yuan(new BigDecimal("-0.001"), true));
        equal("0.5", WidgetAmountScale.fromStored(fractional.value()).value());
        equal("¥0.00", WidgetAmountScale.parse("0").yuan(amount, true));

        WidgetAmountScale negative = WidgetAmountScale.parse("-2");
        equal("-¥246.90", negative.yuan(amount, true));
        equal(-1, negative.signOf(amount));
        equal(-1, negative.direction());
        equal(0, WidgetAmountScale.parse("0").direction());
        equal("+¥50.00", ten.change(AssetDelta.between(new BigDecimal("5"), BigDecimal.ZERO)));
        equal("+¥50.00 (+100.00%)", ten.change(AssetDelta.between(new BigDecimal("10"), new BigDecimal("5"))));

        for (String invalid : new String[]{"", ".", "-", "NaN", "1E10", "1,000", "1 0",
                "1000000000000000000000000000000000000000000000000"}) {
            equal(null, WidgetAmountScale.parse(invalid));
        }
        System.out.println("WidgetAmountScaleTest OK");
    }

    private static void equal(Object expected, Object actual) {
        if (!java.util.Objects.equals(expected, actual)) {
            throw new AssertionError("Expected " + expected + ", got " + actual);
        }
    }
}
