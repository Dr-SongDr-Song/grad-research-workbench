package local.ttfwidget;

import java.util.Arrays;
import java.util.List;

public final class WidgetLayoutTest {
    public static void main(String[] args) {
        WidgetLayout current = WidgetLayout.decode(null, false);
        same("ASSETS,SAVINGS,INCOME,EXPENSE,BOC,CCB", current.encode());
        same("ASSETS,SAVINGS,INCOME,EXPENSE,CUSTOM", WidgetLayout.decode("", true).encode());
        valid(!current.add(WidgetLayout.Module.FUND));
        valid(current.remove(WidgetLayout.Module.EXPENSE));
        valid(current.add(WidgetLayout.Module.FUND));
        valid(current.move(WidgetLayout.Module.FUND, -1));
        valid(current.move(WidgetLayout.Module.SAVINGS, -1));
        same("SAVINGS,ASSETS,INCOME,BOC,FUND,CCB", current.encode());
        same(current.encode(), WidgetLayout.decode(current.encode(), true).encode());
        same("DAILY,BOC", WidgetLayout.decode("DAILY,UNKNOWN,DAILY,BOC", true).encode());
        List<WidgetLayout.Module> bankOnly = WidgetLayout.decode("BOC,CCB", false).row(false);
        valid(bankOnly.equals(Arrays.asList(WidgetLayout.Module.BOC, WidgetLayout.Module.CCB)));
        WidgetLayout single = WidgetLayout.decode("SAVINGS", false);
        valid(!single.remove(WidgetLayout.Module.SAVINGS));
        valid(single.row(false).isEmpty());
        valid(!single.move(WidgetLayout.Module.SAVINGS, -1));
        same("ASSETS,SAVINGS,INCOME,EXPENSE,BOC,CCB", WidgetLayout.decode("obsolete", false).encode());
        System.out.println("WidgetLayoutTest: 15 checks passed");
    }

    private static void same(String expected, String actual) {
        valid(expected.equals(actual));
    }

    private static void valid(boolean condition) {
        if (!condition) throw new AssertionError("widget layout regression");
    }
}
