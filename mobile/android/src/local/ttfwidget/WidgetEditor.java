package local.ttfwidget;

import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.app.DatePickerDialog;
import java.time.LocalDate;
import java.time.ZoneId;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.Switch;
import android.widget.ArrayAdapter;
import android.widget.TextView;
import android.widget.Toast;
import java.util.ArrayList;
import java.util.List;

final class WidgetEditor {
    private final Context context;
    private final SharedPreferences prefs;
    private final WidgetDesign draft;
    private final boolean agendaOnly;
    private final ImageView preview;
    private final LinearLayout modules;
    private final Button theme;
    private final Button previewSize;
    private final Runnable repaint;
    private static final String[] PREVIEW_LABELS = {"跟随桌面", "小尺寸示例", "横版示例", "5×6 示例"};
    private int previewChoice;

    WidgetEditor(Context context, boolean agendaOnly) {
        this(context, agendaOnly, AppWidgetManager.INVALID_APPWIDGET_ID);
    }

    WidgetEditor(Context context, boolean agendaOnly, int widgetId) {
        this.context = context;
        this.agendaOnly = agendaOnly;
        prefs = Widget.prefs(context);
        draft = new WidgetDesign(prefs);
        preview = new ImageView(context);
        preview.setScaleType(ImageView.ScaleType.FIT_CENTER);
        preview.setContentDescription("小组件实时预览");
        modules = vertical();
        theme = button("", this::chooseTheme);
        previewSize = button(PREVIEW_LABELS[0], this::choosePreviewSize);
        int width = Math.min(900, Math.max(560, context.getResources().getDisplayMetrics().widthPixels - dp(54)));
        repaint = () -> {
            WidgetSizeTier[] examples = {null, WidgetSizeTier.S, WidgetSizeTier.M, WidgetSizeTier.TALL};
            WidgetSizeTier example = examples[previewChoice];
            preview.setImageBitmap(Widget.preview(context, draft, width, example, widgetId));
        };
    }

    void show() {
        LinearLayout shell = vertical();
        shell.setPadding(dp(18), dp(12), dp(18), dp(6));
        shell.setBackgroundColor(color(R.color.page_bg));
        shell.setLayoutParams(new LinearLayout.LayoutParams(-1, -1));
        LinearLayout previewCard = vertical();
        previewCard.setPadding(dp(8), dp(5), dp(8), dp(8));
        GradientDrawable panel = new GradientDrawable();
        panel.setColor(color(R.color.brand_tint));
        panel.setCornerRadius(dp(16));
        previewCard.setBackground(panel);
        LinearLayout toolbar = new LinearLayout(context);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.addView(text("实时预览", 15, true), new LinearLayout.LayoutParams(0, -2, 1));
        if (!agendaOnly) toolbar.addView(theme);
        LinearLayout.LayoutParams sizeParams = new LinearLayout.LayoutParams(-2, -2);
        sizeParams.leftMargin = dp(6);
        toolbar.addView(previewSize, sizeParams);
        previewCard.addView(toolbar);
        int windowHeight = context.getResources().getDisplayMetrics().heightPixels;
        previewCard.addView(preview, new LinearLayout.LayoutParams(-1, Math.min(dp(180), windowHeight / 4)));
        shell.addView(previewCard);
        TextView timing = text("保存后更新桌面小组件", 12, false);
        timing.setPadding(dp(4), dp(9), dp(4), dp(6));
        shell.addView(timing);

        ScrollView scroll = new ScrollView(context);
        scroll.setFillViewport(false);
        scroll.addView(modules, new ScrollView.LayoutParams(-1, -2));
        shell.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        AlertDialog dialog = new AlertDialog.Builder(context)
            .setTitle(agendaOnly ? "桌面日程范围" : "小组件模块与布局").setView(shell)
            .setNegativeButton("取消", null)
            .setNeutralButton("恢复默认", null)
            .setPositiveButton("保存", (d, w) -> {
                if (agendaOnly) draft.saveAgenda(prefs);
                else draft.saveLayout(prefs);
                Widget.render(context);
                Toast.makeText(context, agendaOnly ? "桌面日程范围已更新" : "小组件布局已保存", Toast.LENGTH_SHORT).show();
            }).create();
        dialog.setOnDismissListener(d -> preview.removeCallbacks(repaint));
        dialog.show();
        if (dialog.getWindow() != null) dialog.getWindow().setLayout(-1, -1);
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener(v -> {
            if (agendaOnly) draft.resetAgenda();
            else draft.resetLayout();
            rebuild();
        });
        rebuild();
    }

    private void rebuild() {
        modules.removeAllViews();
        if (agendaOnly) renderAgendaControls();
        else renderLayoutControls();
        refreshPreview();
    }

    private void renderLayoutControls() {
        renderRow(true, "横版顶部模块", "添加顶部模块");
        if (draft.layout.row(true).contains(WidgetLayout.Module.ASSETS)) {
            TextView heading = text("总资产下方", 15, true);
            heading.setPadding(dp(5), dp(12), dp(5), 0);
            modules.addView(heading);
            addDetailSwitch("天天基金余额", draft.showFundBalance, checked -> draft.showFundBalance = checked);
            addDetailSwitch("今日收益", draft.showDailyProfit, checked -> draft.showDailyProfit = checked);
        }
        renderRow(false, "横版底部卡片", "添加底部卡片");
        modules.addView(button("紧凑版与横版的指标和颜色", this::editMetrics), new LinearLayout.LayoutParams(-1, -2));
    }

    private void renderAgendaControls() {
        addDetailSwitch("在桌面显示日程", draft.showAgenda, checked -> {
            draft.showAgenda = checked;
            rebuild();
        });
        if (!draft.showAgenda) return;
        addDetailSwitch("精简显示（最多两条）", draft.compactAgenda, checked -> draft.compactAgenda = checked);
        TextView heading = text("日期范围", 16, true);
        heading.setPadding(dp(4), dp(9), dp(4), dp(5));
        modules.addView(heading);
        for (int rowIndex = 0; rowIndex < 3; rowIndex++) {
            LinearLayout choices = new LinearLayout(context);
            for (int column = 0; column < 2; column++) {
                final int choice = rowIndex * 2 + column;
                int days = AgendaRange.DAYS[choice];
                Button option = button(AgendaRange.LABELS[choice], () -> {
                    draft.agendaDays = AgendaRange.DAYS[choice];
                    rebuild();
                });
                if (draft.agendaDays == days) {
                    option.setText("✓ " + AgendaRange.LABELS[choice]);
                    GradientDrawable selected = new GradientDrawable();
                    selected.setCornerRadius(dp(12));
                    selected.setColor(color(R.color.brand_primary));
                    option.setBackground(selected);
                    option.setTextColor(color(R.color.on_primary));
                    option.setSelected(true);
                }
                LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(0, dp(46), 1);
                params.setMargins(dp(3), dp(3), dp(3), dp(3));
                choices.addView(option, params);
            }
            modules.addView(choices);
        }
        if (draft.agendaDays == -1) {
            modules.addView(button("开始日期  " + draft.agendaFrom, () -> pickDate(true)));
            modules.addView(button("结束日期  " + draft.agendaTo, () -> pickDate(false)));
        }
        addDetailSwitch("包含逾期截止任务", draft.agendaIncludeOverdue, checked -> draft.agendaIncludeOverdue = checked);
        addDetailSwitch("显示已完成", draft.agendaIncludeDone, checked -> draft.agendaIncludeDone = checked);
        modules.addView(button("临近截止提醒颜色 · " + draft.agendaUrgentDays + " 天内", this::chooseUrgentDays));
        modules.addView(button("日程显示条数 · " + draft.agendaRows + " 条", this::chooseAgendaRows));
        TextView hint = text("条数只对 4×4 的大组件生效；逾期截止任务始终排在最前。", 12, false);
        hint.setPadding(dp(4), dp(6), dp(4), dp(12));
        modules.addView(hint);
    }

    private void chooseAgendaRows() {
        String[] labels = new String[]{"1 条", "2 条", "3 条", "4 条"};
        new AlertDialog.Builder(context).setTitle("日程显示条数")
            .setSingleChoiceItems(labels, draft.agendaRows - 1, (dialog, selected) -> {
                draft.agendaRows = selected + 1;
                dialog.dismiss();
                rebuild();
            }).setNegativeButton("取消", null).show();
    }

    private void chooseUrgentDays() {
        String[] labels = new String[31];
        for (int i = 0; i < labels.length; i++) labels[i] = i == 0 ? "仅今天和逾期" : i + " 天内";
        new AlertDialog.Builder(context).setTitle("临近截止提醒颜色")
            .setSingleChoiceItems(labels, draft.agendaUrgentDays, (dialog, selected) -> {
                draft.agendaUrgentDays = selected;
                dialog.dismiss();
                rebuild();
            }).setNegativeButton("取消", null).show();
    }

    private void pickDate(boolean first) {
        LocalDate today = LocalDate.now(Widget.ZONE);
        LocalDate last = today.plusDays(364);
        LocalDate selected;
        try { selected = LocalDate.parse(first ? draft.agendaFrom : draft.agendaTo); }
        catch (Exception ignored) { selected = today; }
        if (selected.isBefore(today)) selected = today;
        if (selected.isAfter(last)) selected = last;
        DatePickerDialog picker = new DatePickerDialog(context, (view, year, month, day) -> {
            String chosen = LocalDate.of(year, month + 1, day).toString();
            if (first) {
                draft.agendaFrom = chosen;
                if (draft.agendaTo.compareTo(chosen) < 0) draft.agendaTo = chosen;
            } else {
                draft.agendaTo = chosen;
                if (draft.agendaFrom.compareTo(chosen) > 0) draft.agendaFrom = chosen;
            }
            rebuild();
        }, selected.getYear(), selected.getMonthValue() - 1, selected.getDayOfMonth());
        ZoneId deviceZone = ZoneId.systemDefault();
        picker.getDatePicker().setMinDate(today.atStartOfDay(deviceZone).toInstant().toEpochMilli());
        picker.getDatePicker().setMaxDate(last.atStartOfDay(deviceZone).toInstant().toEpochMilli());
        picker.show();
    }

    private void addDetailSwitch(String title, boolean enabled, java.util.function.Consumer<Boolean> update) {
        Switch control = new Switch(context);
        control.setText(title);
        control.setChecked(enabled);
        control.setMinHeight(dp(48));
        control.setPadding(dp(6), 0, dp(6), 0);
        control.setOnCheckedChangeListener((button, checked) -> {
            update.accept(checked);
            refreshPreview();
        });
        modules.addView(control, new LinearLayout.LayoutParams(-1, -2));
    }

    private void renderRow(boolean top, String heading, String addLabel) {
        TextView title = text(heading, 15, true);
        title.setPadding(dp(5), dp(12), dp(5), dp(3));
        modules.addView(title);
        List<WidgetLayout.Module> row = draft.layout.row(top);
        for (int i = 0; i < row.size(); i++) {
            WidgetLayout.Module module = row.get(i);
            LinearLayout item = new LinearLayout(context);
            item.setGravity(Gravity.CENTER_VERTICAL);
            TextView name = text(module.label, 14, false);
            name.setPadding(dp(6), 0, dp(5), 0);
            item.addView(name, new LinearLayout.LayoutParams(0, -2, 1));
            item.addView(moveButton("↑", module.label + "前移", i > 0,
                () -> { if (draft.layout.move(module, -1)) rebuild(); }));
            item.addView(moveButton("↓", module.label + "后移", i + 1 < row.size(),
                () -> { if (draft.layout.move(module, 1)) rebuild(); }));
            item.addView(moveButton("×", "移除" + module.label, draft.layout.size() > 1,
                () -> { if (draft.layout.remove(module)) rebuild(); }));
            modules.addView(item);
        }
        Button add = button(addLabel, () -> addModule(top));
        add.setEnabled(row.size() < (top ? 2 : 4));
        modules.addView(add, new LinearLayout.LayoutParams(-1, -2));
    }

    private void addModule(boolean top) {
        List<WidgetLayout.Module> available = new ArrayList<>();
        for (WidgetLayout.Module module : WidgetLayout.Module.values())
            if (module.upper == top && draft.layout.canAdd(module)) available.add(module);
        String[] names = new String[available.size()];
        for (int i = 0; i < names.length; i++) names[i] = available.get(i).label;
        new AlertDialog.Builder(context).setTitle("选择模块").setItems(names, (d, i) -> {
            draft.layout.add(available.get(i));
            rebuild();
        }).setNegativeButton("取消", null).show();
    }

    private void chooseTheme() {
        String[] themes = {"跟随系统", "日间", "夜间"};
        new AlertDialog.Builder(context).setTitle("小组件主题").setSingleChoiceItems(themes, draft.theme, (d, i) -> {
            draft.theme = i;
            refreshPreview();
            d.dismiss();
        }).setNegativeButton("取消", null).show();
    }

    private void editMetrics() {
        LinearLayout controls = vertical();
        controls.setPadding(dp(16), dp(10), dp(16), dp(10));
        String[] names = {"总资产模块", "攒钱模块", "自选指标"};
        Spinner[] metric = new Spinner[names.length], color = new Spinner[names.length];
        for (int i = 0; i < names.length; i++) {
            TextView label = text(names[i], 14, true);
            label.setPadding(0, dp(10), 0, dp(4));
            controls.addView(label);
            String[] labels = BankMetrics.labels();
            int selected = draft.metrics[i];
            if (i == 2) {
                labels = java.util.Arrays.copyOf(labels, BankMetrics.DUAL_BANK);
                if (selected == BankMetrics.DUAL_BANK) selected = BankMetrics.BANK;
            }
            metric[i] = picker(labels, selected);
            metric[i].setContentDescription(names[i] + "数据");
            color[i] = picker(Metrics.COLORS, draft.colors[i]);
            color[i].setContentDescription(i == 2 ? "银行卡与自选卡片底色" : names[i] + "底色");
            controls.addView(metric[i], new LinearLayout.LayoutParams(-1, dp(46)));
            controls.addView(color[i], new LinearLayout.LayoutParams(-1, dp(46)));
        }
        ScrollView scroll = new ScrollView(context);
        scroll.addView(controls);
        new AlertDialog.Builder(context).setTitle("指标与颜色").setView(scroll)
            .setNegativeButton("取消", null).setPositiveButton("应用到预览", (d, w) -> {
                for (int i = 0; i < names.length; i++) {
                    draft.metrics[i] = metric[i].getSelectedItemPosition();
                    draft.colors[i] = color[i].getSelectedItemPosition();
                }
                refreshPreview();
            }).show();
    }

    private Spinner picker(String[] labels, int selected) {
        Spinner picker = new Spinner(context);
        ArrayAdapter<String> adapter = new ArrayAdapter<>(context, android.R.layout.simple_spinner_item, labels);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        picker.setAdapter(adapter);
        picker.setSelection(selected);
        return picker;
    }

    private void choosePreviewSize() {
        new AlertDialog.Builder(context).setTitle("预览尺寸").setSingleChoiceItems(PREVIEW_LABELS, previewChoice, (dialog, choice) -> {
            previewChoice = choice;
            refreshPreview();
            dialog.dismiss();
        }).setNegativeButton("取消", null).show();
    }

    private void refreshPreview() {
        theme.setText(draft.theme == 1 ? "日间" : draft.theme == 2 ? "夜间" : "跟随系统");
        previewSize.setText(PREVIEW_LABELS[previewChoice] + " ▾");
        preview.removeCallbacks(repaint);
        preview.post(repaint);
    }

    private int color(int id) {
        return context.getResources().getColor(id, context.getTheme());
    }

    private LinearLayout vertical() {
        LinearLayout panel = new LinearLayout(context);
        panel.setOrientation(LinearLayout.VERTICAL);
        return panel;
    }

    private Button moveButton(String label, String description, boolean enabled, Runnable action) {
        Button button = button(label, action);
        button.setContentDescription(description);
        button.setEnabled(enabled);
        button.setMinimumWidth(0);
        button.setPadding(0, 0, 0, 0);
        button.setLayoutParams(new LinearLayout.LayoutParams(dp(42), dp(46)));
        return button;
    }

    private Button button(String label, Runnable action) {
        Button button = new Button(context);
        button.setAllCaps(false);
        button.setText(label);
        button.setTextSize(13);
        button.setTextColor(color(R.color.brand_primary));
        button.setMinHeight(dp(44));
        GradientDrawable background = new GradientDrawable();
        background.setCornerRadius(dp(13));
        background.setColor(color(R.color.brand_tint));
        button.setBackground(background);
        button.setOnClickListener(v -> action.run());
        return button;
    }

    private TextView text(String value, int size, boolean bold) {
        TextView text = new TextView(context);
        text.setText(value);
        text.setTextSize(size);
        if (bold) text.setTypeface(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD);
        return text;
    }

    private int dp(int value) { return Math.round(value * context.getResources().getDisplayMetrics().density); }
}


