package local.ttfwidget;

import android.Manifest;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.OperationCanceledException;

/** Lets Android schedule an offline catch-up scan when the app is closed. */
public final class SmsScanJob extends JobService {
    private static final int JOB_ID = 43;
    private static final long CATCH_UP_MS = 5 * 60_000L;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static CancellationSignal foregroundScan;
    private final Handler main = new Handler(Looper.getMainLooper());
    private CancellationSignal active;

    static void migrate(SharedPreferences preferences) {
        boolean previous = preferences.getBoolean("bankCaptureEnabled", true);
        SharedPreferences.Editor edit = preferences.edit();
        if (!preferences.contains("bankBackgroundScan")) edit.putBoolean("bankBackgroundScan", previous);
        if (!preferences.contains("bankForegroundScan")) edit.putBoolean("bankForegroundScan", previous);
        if (!preferences.getBoolean("bankBalanceOnly", false)) {
            edit.remove("bankAutoScanResult").remove("bankAutoScanAt")
                .remove("bankForegroundScanResult").remove("bankForegroundScanAt")
                .putBoolean("bankBalanceOnly", true);
        }
        edit.apply();
    }

    private static boolean enabled(Context context, String option) {
        SharedPreferences p = Widget.prefs(context);
        return p.getBoolean(option, p.getBoolean("bankCaptureEnabled", true))
            && context.checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED;
    }

    static void configure(Context context) {
        if (!enabled(context, "bankForegroundScan") && foregroundScan != null) {
            foregroundScan.cancel();
            foregroundScan = null;
        }
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        if (jobs == null) return;
        if (!enabled(context, "bankBackgroundScan")) {
            jobs.cancel(JOB_ID);
            return;
        }
        int minutes = Widget.prefs(context).getInt("bankScanInterval", 30);
        long interval = Math.max(15, Math.min(120, minutes)) * 60_000L;
        JobInfo pending = jobs.getPendingJob(JOB_ID);
        if (pending == null || pending.getIntervalMillis() != interval) {
            jobs.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(context, SmsScanJob.class))
                .setPeriodic(interval).setPersisted(true).build());
        }
    }

    static void catchUpNow(Context context) {
        Context app = context.getApplicationContext();
        if (!enabled(app, "bankForegroundScan") || foregroundScan != null) return;
        if (System.currentTimeMillis() - Widget.prefs(app).getLong("bankForegroundScanAt", 0L) < CATCH_UP_MS) return;
        CancellationSignal signal = new CancellationSignal();
        foregroundScan = signal;
        new Thread(() -> {
            String result;
            try {
                result = SmsReceiver.scanRecentSms(app, signal);
            } catch (OperationCanceledException e) {
                return;
            } catch (RuntimeException e) {
                result = "打开 App 时补扫失败";
            }
            String summary = result;
            MAIN.post(() -> {
                if (foregroundScan != signal) return;
                foregroundScan = null;
                if (enabled(app, "bankForegroundScan")) {
                    Widget.prefs(app).edit().putLong("bankForegroundScanAt", System.currentTimeMillis())
                        .putString("bankForegroundScanResult", summary).apply();
                }
            });
        }, "bank-sms-catchup").start();
    }

    @Override public boolean onStartJob(JobParameters params) {
        if (!enabled(this, "bankBackgroundScan")) return false;
        cancelScan();
        CancellationSignal signal = new CancellationSignal();
        active = signal;
        new Thread(() -> {
            try {
                String result = SmsReceiver.scanRecentSms(this, signal);
                main.post(() -> finishScan(params, signal, result));
            } catch (OperationCanceledException e) {
                // Android has stopped this run.
            } catch (RuntimeException e) {
                main.post(() -> finishScan(params, signal, "后台补扫失败"));
            }
        }, "bank-sms-scan").start();
        return true;
    }

    private void finishScan(JobParameters params, CancellationSignal signal, String result) {
        if (active != signal) return;
        active = null;
        if (enabled(this, "bankBackgroundScan")) {
            Widget.prefs(this).edit()
                .putLong("bankAutoScanAt", System.currentTimeMillis())
                .putString("bankAutoScanResult", result)
                .apply();
        }
        jobFinished(params, false);
    }

    @Override public boolean onStopJob(JobParameters params) {
        cancelScan();
        return enabled(this, "bankBackgroundScan");
    }

    @Override public void onDestroy() {
        cancelScan();
        super.onDestroy();
    }

    private void cancelScan() {
        if (active == null) return;
        active.cancel();
        active = null;
    }
}


