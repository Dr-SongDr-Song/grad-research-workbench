package local.ttfwidget;
import android.app.job.*;
import android.content.*;
import android.os.*;
import android.util.Base64;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;
import org.json.*;

public class AgendaSync extends JobService {
    private static final int PERIODIC = 51, MANUAL = 52;

    static void configure(Context context) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (WorkbenchConnection.active(context)) {
            scheduler.cancel(PERIODIC);
            scheduler.cancel(MANUAL);
            return;
        }
        SharedPreferences prefs = ResearchAgenda.store(context);
        int minutes = prefs.getInt("periodMinutes", 30);
        if (prefs.getString("url", "").isEmpty() || minutes == 0) {
            scheduler.cancel(PERIODIC);
            return;
        }
        long interval = minutes * 60_000L;
        JobInfo running = scheduler.getPendingJob(PERIODIC);
        if (running != null && running.getIntervalMillis() == interval) return;
        scheduler.schedule(new JobInfo.Builder(PERIODIC, new ComponentName(context, AgendaSync.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(interval).build());
    }

    static void request(Context context, boolean replacePending) {
        if (WorkbenchConnection.active(context)) {
            AssetSync.request(context, true);
            return;
        }
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (scheduler.getPendingJob(MANUAL) != null && !replacePending) return;
        if (scheduler.getPendingJob(MANUAL) != null) scheduler.cancel(MANUAL);
        int result = scheduler.schedule(new JobInfo.Builder(MANUAL, new ComponentName(context, AgendaSync.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
        ResearchAgenda.store(context).edit()
            .putString("status", result == JobScheduler.RESULT_SUCCESS ? "等待网络同步" : "无法安排同步，请重试")
            .apply();
    }
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final java.util.Map<JobParameters, Future<?>> active = new java.util.HashMap<>();
    @Override public boolean onStartJob(JobParameters params) {
        if (WorkbenchConnection.active(this)) return false;
        SharedPreferences p = ResearchAgenda.store(this);
        String url = p.getString("url", ""), password = p.getString("password", "");
        long editGeneration = p.getLong("editGeneration", 0L);
        if (url.isEmpty() || (params.getJobId() == PERIODIC && p.getInt("periodMinutes", 30) == 0)) return false;
        p.edit().putString("status", "正在同步…").apply();
        active.put(params, worker.submit(() -> {
            JSONObject received = null;
            // D7：默认文案也带归因；任何分支失败都沿用「保留上次日程」语义。
            String status = attributed(Metrics.EC_SERVER);
            HttpsURLConnection conn = null;
            try {
                conn = (HttpsURLConnection) new URL(url).openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(12000);
                conn.setRequestProperty("Authorization", "Basic " + Base64.encodeToString(
                    ("agenda:" + password).getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));
                int code = conn.getResponseCode();
                if (code != 200) status = attributed(AgendaRange.httpFailureCode(code));
                if (code == 200) {
                    try (InputStream in = conn.getInputStream()) {
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[4096];
                        for (int n; (n = in.read(buf)) != -1;) {
                            if (out.size() + n > 4194304) throw new IOException("Agenda too large");
                            out.write(buf, 0, n);
                        }
                        JSONObject json = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
                        // R8：兼容服务端窗口 ±1 天，不再因 363/365 天整窗拒收。
                        if (!AgendaRange.windowMatches(json.optString("firstDay"), json.optString("lastDay")))
                            throw new JSONException("Invalid window");
                        json.getJSONArray("events");
                        received = json;
                        status = Metrics.TXT_SUCCESS;
                    }
                }
            } catch (Exception failure) {
                // D7：按异常类型给出明确归因，复用 Metrics 的冻结文案表；不吞异常细节。
                status = attributed(AgendaRange.failureCode(failure));
            } finally { if (conn != null) conn.disconnect(); }
            JSONObject result = received;
            String message = status;
            main.post(() -> {
                if (active.remove(params) == null) return;
                if (!WorkbenchConnection.active(this) && url.equals(p.getString("url", "")) && password.equals(p.getString("password", ""))
                        && editGeneration == p.getLong("editGeneration", 0L)) {
                    SharedPreferences.Editor editor = p.edit().putString("status", message);
                    if (result != null) ResearchAgenda.cacheSnapshot(editor, result);
                    editor.apply();
                }
                Widget.render(this);
                jobFinished(params, false);
            });
        }));
        return true;
    }

    /** 复用 Metrics 的错误归因文案，并显式说明旧日程仍在，便于用户自助排障。 */
    private static String attributed(String code) {
        String message = Metrics.errorMessage(code);
        return message.contains("保留") ? message : message + "，保留上次日程";
    }

    @Override public boolean onStopJob(JobParameters params) {
        Future<?> task = active.remove(params);
        if (task != null) {
            task.cancel(true);
            ResearchAgenda.store(this).edit().putString("status", "同步中断，可手动重试").apply();
        }
        return false;
    }
    @Override public void onDestroy() { worker.shutdownNow(); super.onDestroy(); }
}
