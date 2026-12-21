package local.ttfwidget;

import java.math.BigDecimal;

public final class SavingsProgressTest {
    public static void main(String[] args) {
        check(null, "—", -1f);
        check("0", "0%", 0f);
        check("-250", "-1%", 0f);
        check("3309.14", "17%", 0.16546f);
        check("20000", "100%", 1f);
        check("24600", "123%", 1f);
        check("250", 500, "50%", 0.5f);
        check("1500", 1000, "150%", 1f);
        check("0.50", 1, "50%", 0.5f);
        check("250", 0, "—", -1f);
        check("250", -5, "—", -1f);
        check("99999999999999999999", 20000, "500000000000000000%", 1f);
        System.out.println("SavingsProgressTest: 12 cases passed");
    }

    private static void check(String amount, String percent, float fraction) {
        check(amount, 20000, percent, fraction);
    }

    private static void check(String amount, int goal, String percent, float fraction) {
        SavingsProgress actual = new SavingsProgress(amount == null ? null : new BigDecimal(amount), goal);
        if (!percent.equals(actual.percent()) || Math.abs(fraction - actual.fraction()) > 0.000001f) {
            throw new AssertionError(amount + " → " + actual.percent() + ", " + actual.fraction());
        }
    }
}

