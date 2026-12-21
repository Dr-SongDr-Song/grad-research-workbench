package local.ttfwidget;

import java.math.BigDecimal;
import java.math.RoundingMode;

final class SavingsProgress {
    final BigDecimal saved;
    final BigDecimal goal;

    SavingsProgress(BigDecimal saved, int goal) {
        this.saved = saved;
        this.goal = BigDecimal.valueOf(goal);
    }

    String percent() {
        if (saved == null || goal.signum() <= 0) return "—";
        return saved.movePointRight(2).divide(goal, 0, RoundingMode.HALF_UP).toPlainString() + "%";
    }

    float fraction() {
        if (saved == null || goal.signum() <= 0) return -1f;
        if (saved.signum() <= 0) return 0f;
        if (saved.compareTo(goal) >= 0) return 1f;
        return saved.divide(goal, 5, RoundingMode.HALF_UP).floatValue();
    }
}
