package local.ttfwidget;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** Layout stored as ordered module IDs so older preference files remain valid. */
final class WidgetLayout {
    enum Module {
        ASSETS("账户总资产", true), SAVINGS("本月攒下与进度", true),
        INCOME("本月收入", false), EXPENSE("本月支出", false),
        BOC("中行余额", false), CCB("建行余额", false),
        FUND("基金资产", false), DAILY("今日收益", false), CUSTOM("自选指标", false);

        final String label;
        final boolean upper;
        Module(String label, boolean upper) {
            this.label = label;
            this.upper = upper;
        }
    }

    private final List<Module> upper = new ArrayList<>();
    private final List<Module> lower = new ArrayList<>();

    static WidgetLayout defaults(boolean customBank) {
        WidgetLayout layout = new WidgetLayout();
        layout.add(Module.ASSETS);
        layout.add(Module.SAVINGS);
        layout.add(Module.INCOME);
        layout.add(Module.EXPENSE);
        if (customBank) layout.add(Module.CUSTOM);
        else {
            layout.add(Module.BOC);
            layout.add(Module.CCB);
        }
        return layout;
    }

    static WidgetLayout decode(String value, boolean customBank) {
        WidgetLayout layout = new WidgetLayout();
        if (value != null) {
            for (String id : value.split(",")) {
                try { layout.add(Module.valueOf(id)); }
                catch (IllegalArgumentException ignored) {}
            }
        }
        return layout.size() == 0 ? defaults(customBank) : layout;
    }

    String encode() {
        List<String> names = new ArrayList<>();
        for (Module module : upper) names.add(module.name());
        for (Module module : lower) names.add(module.name());
        return String.join(",", names);
    }

    List<Module> row(boolean top) { return Collections.unmodifiableList(top ? upper : lower); }
    int size() { return upper.size() + lower.size(); }

    boolean canAdd(Module module) {
        List<Module> target = module.upper ? upper : lower;
        return target.size() < (module.upper ? 2 : 4) && !target.contains(module);
    }

    boolean add(Module module) {
        return canAdd(module) && (module.upper ? upper : lower).add(module);
    }

    boolean remove(Module module) {
        return size() > 1 && (module.upper ? upper : lower).remove(module);
    }

    boolean move(Module module, int delta) {
        List<Module> target = module.upper ? upper : lower;
        int current = target.indexOf(module), next = current + delta;
        if (current < 0 || next < 0 || next >= target.size()) return false;
        Collections.swap(target, current, next);
        return true;
    }
}
