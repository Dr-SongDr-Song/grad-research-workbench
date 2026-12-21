package local.ttfwidget;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/** Display settings and sampling for the recorded daily total-asset series. */
final class AssetTrend {
    static final String WINDOW_KEY = "assetTrendWindowDays";
    static final String STEP_KEY = "assetTrendStepDays";
    static final int DEFAULT_WINDOW = 30, DEFAULT_STEP = 1, MAX_WINDOW = 730;

    final int windowDays, stepDays;

    AssetTrend(int windowDays, int stepDays) {
        this.windowDays = Math.max(2, Math.min(MAX_WINDOW, windowDays));
        this.stepDays = Math.max(1, Math.min(this.windowDays - 1, stepDays));
    }

    String summary() {
        return "近 " + windowDays + " 天 · 每 " + stepDays + " 天";
    }

    LocalDate start(LocalDate today) {
        return today.minusDays(windowDays - 1L);
    }

    static final class Point {
        final int day;
        final BigDecimal amount;

        Point(int day, BigDecimal amount) {
            this.day = day;
            this.amount = amount;
        }
    }

    /** The latest real observation in each interval ending at today, at its actual date. */
    List<Point> points(Map<String, ?> history, LocalDate today) {
        LocalDate first = start(today);
        List<Point> points = new ArrayList<>();
        for (int end = windowDays - 1; end >= 0; end -= stepDays) {
            for (int day = end; day > end - stepDays && day >= 0; day--) {
                Object raw = history.get(first.plusDays(day).toString());
                BigDecimal amount = raw instanceof String ? AssetMath.num((String) raw) : null;
                if (amount != null) {
                    points.add(new Point(day, amount));
                    break;
                }
            }
        }
        Collections.reverse(points);
        return points;
    }

    /** PCHIP slopes through the actual samples. Opposite slopes meet at a flat extremum. */
    static double[] slopes(double[] x, double[] y) {
        int n = x.length;
        double[] result = new double[n];
        if (n < 2) return result;
        double[] width = new double[n - 1];
        double[] secant = new double[n - 1];
        for (int i = 0; i < n - 1; i++) {
            width[i] = x[i + 1] - x[i];
            secant[i] = (y[i + 1] - y[i]) / width[i];
        }
        result[0] = secant[0];
        result[n - 1] = secant[n - 2];
        for (int i = 1; i < n - 1; i++) {
            double before = secant[i - 1], after = secant[i];
            if (before * after <= 0) continue;
            double w1 = 2 * width[i] + width[i - 1];
            double w2 = width[i] + 2 * width[i - 1];
            result[i] = (w1 + w2) / (w1 / before + w2 / after);
        }
        return result;
    }
}
