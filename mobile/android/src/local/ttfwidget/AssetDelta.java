package local.ttfwidget;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** A real observed amount-to-amount comparison; never estimates missing history. */
final class AssetDelta {
    final BigDecimal difference;
    final BigDecimal percent;

    private AssetDelta(BigDecimal difference, BigDecimal percent) {
        this.difference = difference;
        this.percent = percent;
    }

    static AssetDelta between(BigDecimal now, BigDecimal earlier) {
        if (now == null || earlier == null || earlier.signum() < 0) return null;
        BigDecimal diff = now.subtract(earlier).setScale(2, RoundingMode.HALF_UP);
        BigDecimal change = earlier.signum() == 0 ? null : diff.movePointRight(2)
            .divide(earlier, 2, RoundingMode.HALF_UP);
        return new AssetDelta(diff, change);
    }

    String formatted() {
        return AssetMath.yuan(difference, true) + percentSuffix();
    }

    String percentSuffix() {
        return percent == null ? "" : " (" + (percent.signum() > 0 ? "+" : "") + percent.toPlainString() + "%)";
    }
}
