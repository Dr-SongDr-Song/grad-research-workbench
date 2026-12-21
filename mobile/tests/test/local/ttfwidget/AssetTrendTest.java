package local.ttfwidget;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class AssetTrendTest {
    public static void main(String[] args) {
        LocalDate today = LocalDate.of(2026, 11, 23);
        Map<String, String> history = Map.of(
            "2026-11-16", "9999", "2026-11-17", "10.00", "2026-11-18", "11.00",
            "2026-11-19", "invalid", "2026-11-20", "20.00",
            "2026-11-21", "21.00", "2026-11-22", "22.00", "2026-11-24", "9999",
            "manual:2026-10", "10000");
        AssetTrend weekly = new AssetTrend(7, 3);
        equal(LocalDate.of(2026, 11, 17), weekly.start(today));
        List<AssetTrend.Point> points = weekly.points(history, today);
        equal(3, points.size());
        equal(0, points.get(0).day);
        equal(3, points.get(1).day);
        equal(5, points.get(2).day);
        equal("22.00", points.get(2).amount.toPlainString());
        equal(5, new AssetTrend(7, 1).points(history, today).size());
        equal(0, new AssetTrend(2, 1).points(Map.of("2026-11-21", "1"), today).size());
        equal(730, new AssetTrend(900, 1).windowDays);
        equal(1, new AssetTrend(2, 9).stepDays);

        double[] x = {0, 3, 4, 7, 10};
        double[] y = {0.2, 0.3, 0.7, 0.55, 0.55};
        double[] slopes = AssetTrend.slopes(x, y);
        if (!(slopes[1] > 0)) throw new AssertionError("Rising samples should have a positive tangent");
        equal(0.0, slopes[2]);
        equal(0.0, slopes[3]);
        for (int i = 0; i < x.length - 1; i++) {
            double third = (x[i + 1] - x[i]) / 3.0;
            double low = Math.min(y[i], y[i + 1]), high = Math.max(y[i], y[i + 1]);
            for (int tick = 0; tick <= 20; tick++) {
                double u = tick / 20.0, v = 1 - u;
                double value = v * v * v * y[i] + 3 * v * v * u * (y[i] + third * slopes[i])
                    + 3 * v * u * u * (y[i + 1] - third * slopes[i + 1]) + u * u * u * y[i + 1];
                if (value < low - 1e-9 || value > high + 1e-9) throw new AssertionError("Curve overshot its data");
            }
        }
        System.out.println("AssetTrendTest OK");
    }

    private static void equal(Object expected, Object actual) {
        if (!expected.equals(actual)) throw new AssertionError("Expected " + expected + ", got " + actual);
    }
}
