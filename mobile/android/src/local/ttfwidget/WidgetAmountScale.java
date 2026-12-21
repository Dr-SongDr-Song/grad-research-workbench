package local.ttfwidget;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.regex.Pattern;

/** A multiplier for presentation only. Apply it after reading and calculating real amounts. */
final class WidgetAmountScale {
    static final String PREFERENCE = "widgetAmountMultiplier";
    static final WidgetAmountScale ORIGINAL = new WidgetAmountScale(BigDecimal.ONE);
    private static final Pattern DECIMAL = Pattern.compile("[+-]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)");
    private static final int MAX_INPUT_LENGTH = 48;

    private final BigDecimal factor;

    private WidgetAmountScale(BigDecimal factor) {
        this.factor = factor;
    }

    static WidgetAmountScale parse(String input) {
        if (input == null) return null;
        String text = input.trim();
        if (text.length() > MAX_INPUT_LENGTH || !DECIMAL.matcher(text).matches()) return null;
        BigDecimal factor = new BigDecimal(text).stripTrailingZeros();
        if (factor.toPlainString().length() > MAX_INPUT_LENGTH) return null;
        return factor.compareTo(BigDecimal.ONE) == 0 ? ORIGINAL : new WidgetAmountScale(factor);
    }

    static WidgetAmountScale fromStored(String input) {
        WidgetAmountScale scale = parse(input);
        return scale == null ? ORIGINAL : scale;
    }

    boolean enabled() {
        return this != ORIGINAL;
    }

    String value() {
        return factor.toPlainString();
    }

    String yuan(BigDecimal amount, boolean signed) {
        return AssetMath.yuan(amount == null ? null : scaled(amount), signed);
    }

    int signOf(BigDecimal amount) {
        return scaled(amount).signum();
    }

    String change(AssetDelta delta) {
        return yuan(delta.difference, true) + delta.percentSuffix();
    }

    private BigDecimal scaled(BigDecimal amount) {
        return enabled() ? amount.multiply(factor).setScale(2, RoundingMode.HALF_UP) : amount;
    }

    int direction() { return factor.signum(); }
}
