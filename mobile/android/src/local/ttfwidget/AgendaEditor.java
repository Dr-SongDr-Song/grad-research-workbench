package local.ttfwidget;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.Base64;
import android.view.WindowManager;
import android.widget.*;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;
import org.json.JSONObject;

final class AgendaEditor {
    private static LinearLayout form(Activity activity) {
        LinearLayout panel = new LinearLayout(activity);
        panel.setOrientation(LinearLayout.VERTICAL);
        int padding = Math.round(20 * activity.getResources().getDisplayMetrics().density);
        panel.setPadding(padding, padding / 2, padding, padding / 2);
        return panel;
    }

    static void permission(Activity activity, Runnable after) {
        if (WorkbenchConnection.active(activity)) {
            if (after != null) after.run();
            else Toast.makeText(activity, "日程编辑沿用工作台同步密码", Toast.LENGTH_SHORT).show();
            return;
        }
        EditText password = new EditText(activity);
        password.setSingleLine();
        password.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        password.setHint("粘贴电脑控制台的编辑密码");
        LinearLayout panel = form(activity);
        panel.addView(password);
        TextView hint = new TextView(activity);
        hint.setText("在电脑控制台 v1.1 的科研日程卡片中点击「编辑密码」。保存后可修改科研工作台中的日程。");
        panel.addView(hint);
        AlertDialog dialog = new AlertDialog.Builder(activity).setTitle("手机日程编辑权限").setView(panel)
            .setNegativeButton("取消", null).setPositiveButton("保存", null).create();
        dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        dialog.show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String key = password.getText().toString().trim();
            if (key.length() < 32) {
                password.setError("请完整复制编辑密码");
                return;
            }
            ResearchAgenda.store(activity).edit().putString("editPassword", key).apply();
            dialog.dismiss();
            if (after != null) after.run();
        });
    }

    private static EditText field(Activity activity, LinearLayout panel, String label, String value) {
        float density = activity.getResources().getDisplayMetrics().density;
        TextView caption = new TextView(activity);
        caption.setText(label);
        caption.setTextSize(13);
        caption.setPadding(Math.round(4 * density), Math.round(10 * density), 0, Math.round(4 * density));
        panel.addView(caption);
        EditText input = new EditText(activity);
        input.setSingleLine();
        input.setText(value);
        input.setTextSize(17);
        int padding = Math.round(12 * density);
        input.setPadding(padding, padding, padding, padding);
        input.setMinimumHeight(Math.round(50 * density));
        panel.addView(input);
        return input;
    }

    /** 弹窗铺开到屏幕宽度的一定比例：默认 AlertDialog 在手机上偏窄，字段挤成一团。 */
    private static void widen(Activity activity, AlertDialog dialog, float ratio) {
        android.util.DisplayMetrics metrics = activity.getResources().getDisplayMetrics();
        int width = Math.round(metrics.widthPixels * ratio);
        if (dialog.getWindow() != null) {
            dialog.getWindow().setLayout(width, android.view.ViewGroup.LayoutParams.WRAP_CONTENT);
        }
    }

    static void create(Settings activity) {
        if (ResearchAgenda.store(activity).getString("url", "").isEmpty()) {
            activity.agendaConnection();
            return;
        }
        new AlertDialog.Builder(activity).setTitle("新增日程")
            .setItems(new String[]{"日程安排（可设置时间）", "截止任务"}, (dialog, type) -> {
                try {
                    JSONObject event = new JSONObject().put("title", "")
                        .put("date", LocalDate.now(Widget.ZONE).toString()).put("start", "")
                        .put("priority", "medium").put("done", false).put("kind", type == 0 ? "plan" : "deadline");
                    open(activity, event, true);
                } catch (Exception e) {
                    Toast.makeText(activity, "无法打开新增日程", Toast.LENGTH_SHORT).show();
                }
            }).setNegativeButton("取消", null).show();
    }

    static void show(Settings activity, JSONObject event) {
        open(activity, event, false);
    }

    private static void open(Settings activity, JSONObject event, boolean creating) {
        SharedPreferences prefs = ResearchAgenda.store(activity);
        if (!creating && (event.optJSONObject("ref") == null || event.optString("version").isEmpty())) {
            boolean viewOnly = prefs.contains("editable") && !prefs.getBoolean("editable", false);
            new AlertDialog.Builder(activity).setTitle(viewOnly ? "当前日程仅供查看" : "请先同步日程")
                .setMessage(viewOnly
                    ? "请打开电脑科研工作台，核对手机使用的是同步控制台当前的日程地址，再同步一次。"
                    : "这条日程缺少编辑信息。同步完成后，请重新打开这条日程。")
                .setNeutralButton("连接设置", (dialog, which) -> activity.agendaConnection())
                .setNegativeButton("取消", null)
                .setPositiveButton("同步日程", (dialog, which) -> activity.syncAgenda())
                .show();
            return;
        }
        if (!WorkbenchConnection.active(activity) && prefs.getString("editPassword", "").isEmpty()) {
            permission(activity, () -> open(activity, event, creating));
            return;
        }
        LinearLayout panel = form(activity);
        EditText title = field(activity, panel, "标题", event.optString("title"));
        Button date = new Button(activity);
        date.setText(event.optString("date"));
        date.setAllCaps(false);
        date.setTextSize(17);
        panel.addView(date, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            Math.round(52 * activity.getResources().getDisplayMetrics().density)));
        date.setOnClickListener(v -> {
            LocalDate selected;
            try { selected = LocalDate.parse(date.getText().toString()); }
            catch (Exception e) { selected = LocalDate.now(Widget.ZONE); }
            new DatePickerDialog(activity, (picker, year, month, day) ->
                date.setText(LocalDate.of(year, month + 1, day).toString()),
                selected.getYear(), selected.getMonthValue() - 1, selected.getDayOfMonth()).show();
        });
        boolean deadline = "deadline".equals(event.optString("kind"));
        EditText time = field(activity, panel, deadline ? "截止任务按日期保存" : "时间（HH:mm，留空为全天）", event.optString("start"));
        time.setEnabled(!deadline);
        TextView priorityLabel = new TextView(activity);
        priorityLabel.setText("优先级");
        panel.addView(priorityLabel);
        Spinner priority = new Spinner(activity);
        ArrayAdapter<String> adapter = new ArrayAdapter<>(activity, android.R.layout.simple_spinner_item,
            new String[]{"普通", "重要", "低"});
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        priority.setAdapter(adapter);
        priority.setSelection("high".equals(event.optString("priority")) ? 1 : "low".equals(event.optString("priority")) ? 2 : 0);
        panel.addView(priority);
        CheckBox done = new CheckBox(activity);
        done.setText("已完成");
        done.setChecked(event.optBoolean("done"));
        panel.addView(done);
        TextView status = new TextView(activity);
        status.setText("保存后同步回电脑科研工作台。");
        panel.addView(status);
        ScrollView scroll = new ScrollView(activity);
        scroll.addView(panel);
        AlertDialog dialog = new AlertDialog.Builder(activity).setTitle(creating ? "新增日程" : "修改日程").setView(scroll)
            .setNegativeButton("取消", null).setPositiveButton("保存到电脑", null).create();
        String[] previous = {"", ""};
        dialog.show();
        widen(activity, dialog, 0.94f);
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String name = title.getText().toString().trim();
            String start = deadline ? "" : time.getText().toString().trim();
            if (name.isEmpty() || name.length() > 500) { title.setError("请输入 1～500 字的标题"); return; }
            if (!start.matches("^$|^([01]\\d|2[0-3]):[0-5]\\d$")) { time.setError("时间格式示例 14:30"); return; }
            try {
                JSONObject changes = new JSONObject().put("title", name).put("date", date.getText().toString())
                    .put("start", start).put("priority", new String[]{"medium", "high", "low"}[priority.getSelectedItemPosition()])
                    .put("done", done.isChecked());
                String serialized = changes.toString();
                if (!serialized.equals(previous[0])) {
                    previous[0] = serialized;
                    previous[1] = UUID.randomUUID().toString();
                }
                JSONObject request = new JSONObject().put("changes", changes).put("operationId", previous[1]);
                if (creating) {
                    request.put("mode", "create").put("kind", event.getString("kind"));
                } else {
                    request.put("ref", event.getJSONObject("ref")).put("version", event.getString("version"));
                }
                dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false);
                dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setEnabled(false);
                dialog.setCancelable(false);
                status.setText("正在保存到电脑…");
                save(activity, prefs, request, dialog, status);
            } catch (Exception e) { status.setText("无法准备修改内容，请重新同步后再试"); }
        });
    }

    private static void save(Activity activity, SharedPreferences prefs, JSONObject request, AlertDialog dialog, TextView status) {
        String address = prefs.getString("url", "");
        String readKey = prefs.getString("password", ""), editKey = prefs.getString("editPassword", "");
        long generation = prefs.getLong("editGeneration", 0L) + 1;
        prefs.edit().putLong("editGeneration", generation).putString("status", "正在保存日程…").apply();
        Context app = activity.getApplicationContext();
        boolean unified = WorkbenchConnection.active(app);
        new Thread(() -> {
            JSONObject result = null;
            int code = 0;
            String message = "无法连接电脑，请检查电脑工作台和同步控制台。修改内容仍保留在此窗口。";
            HttpsURLConnection connection = null;
            WorkbenchConnection used = null;
            try {
                if (unified) {
                    used = WorkbenchConnection.current(app);
                    JSONObject reply = used.edit(request);
                    code = reply.getInt("editStatus");
                    result = reply.optJSONObject(code == 200 ? "agenda" : "error");
                } else {
                URL endpoint = new URL(new URL(address), "/agenda-edit");
                connection = (HttpsURLConnection) endpoint.openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(10000);
                connection.setReadTimeout(15000);
                connection.setRequestMethod("POST");
                connection.setDoOutput(true);
                connection.setRequestProperty("Authorization", "Basic " + Base64.encodeToString(
                    ("agenda:" + readKey).getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));
                connection.setRequestProperty("X-Agenda-Edit-Key", editKey);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                byte[] body = request.toString().getBytes(StandardCharsets.UTF_8);
                connection.setFixedLengthStreamingMode(body.length);
                try (OutputStream out = connection.getOutputStream()) { out.write(body); }
                code = connection.getResponseCode();
                InputStream stream = code == 200 ? connection.getInputStream() : connection.getErrorStream();
                if (stream != null) {
                    try (InputStream in = stream; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                        byte[] buffer = new byte[4096];
                        for (int n; (n = in.read(buffer)) >= 0;) {
                            if (out.size() + n > 4194304) throw new IOException("Response too large");
                            out.write(buffer, 0, n);
                        }
                        try { result = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8)); }
                        catch (JSONException invalid) { if (code == 200) throw invalid; }
                    }
                }
                }
                if (code == 200) {
                    if (result == null || !AgendaRange.windowMatches(result.optString("firstDay"),
                        result.optString("lastDay"))) throw new IOException("Invalid snapshot");
                    result.getJSONArray("events");
                    message = "已保存到电脑";
                } else if (code == 403) message = unified ? "工作台密码不正确，请检查连接" : "编辑密码不正确，请取消后重新设置手机编辑权限";
                else if (code == 401) message = "日程连接密码不正确，请检查连接设置";
                else if (code == 404 && result != null && result.has("error"))
                    message = result.optString("error") + "，请同步后重试";
                else if (code == 404 || code == 405)
                    message = "当前地址没有日程编辑服务，请核对电脑同步控制台当前的日程地址";
                else if (code == 503) message = "电脑端编辑服务暂不可用，请打开科研工作台后重试";
                else if (result != null) message = result.optString("error", "保存失败，请重试");
            } catch (WorkbenchConnection.HttpStatus failure) {
                code = failure.status;
                if (code == 403) message = "工作台密码不正确，请检查连接";
            } catch (Exception ignored) { code = 0; result = null; }
            finally { if (connection != null) connection.disconnect(); }
            final int responseCode = code;
            final JSONObject received = result;
            final String outcome = message;
            final WorkbenchConnection verified = used;
            new Handler(Looper.getMainLooper()).post(() -> {
                boolean sameConnection;
                try {
                    sameConnection = unified ? (verified == null ? WorkbenchConnection.active(app) : verified.matches(app))
                        : !WorkbenchConnection.active(app) && address.equals(prefs.getString("url", ""))
                            && readKey.equals(prefs.getString("password", ""));
                } catch (Exception ignored) { sameConnection = false; }
                boolean success = responseCode == 200 && received != null && sameConnection;
                if (sameConnection && prefs.getLong("editGeneration", 0L) == generation) {
                    SharedPreferences.Editor edit = prefs.edit().putString("status", outcome).putLong("editGeneration", generation + 1);
                    if (success) ResearchAgenda.cacheSnapshot(edit, received);
                    edit.apply();
                    if (success) Widget.render(app);
                }
                if (activity.isFinishing() || activity.isDestroyed()) return;
                if (success) {
                    dialog.dismiss();
                    Toast.makeText(activity, "已保存到电脑科研工作台", Toast.LENGTH_SHORT).show();
                } else {
                    dialog.setCancelable(true);
                    dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setEnabled(true);
                    dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(responseCode != 409 && responseCode != 404);
                    status.setText(sameConnection ? outcome : "连接设置已改变，请重新同步并核对电脑上的保存结果");
                    if (responseCode == 409 || responseCode == 404) AgendaSync.request(app, false);
                }
            });
        }, "AgendaSave").start();
    }
}

