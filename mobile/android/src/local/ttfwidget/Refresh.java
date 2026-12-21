package local.ttfwidget;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.app.job.JobScheduler;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.util.Base64;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.MalformedURLException;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLException;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Android sync pipeline. Backend-owned, single file.
 *
 * Contract (docs/01): SharedPreferences "widget" / MODE_PRIVATE is the single
 * source of truth. This class writes ONLY these keys:
 *   snapshot, syncState, syncErrorCode, lastSuccessAtUtc, lastAttemptAtUtc.
 * It NEVER writes "syncStatus" (front-end display text) and NEVER contains any
 * human-readable status string - only machine error codes are written.
 *
 * P0-01: stream the whole body to EOF (1 MiB guard, BAD_PAYLOAD on overflow);
 *        the old fixed 4096-byte buffer silently dropped long JSON.
 * P0-04: state machine source of truth, SYNCING has a guaranteed exit.
 * P0-06: 12 error codes, no swallowed exceptions.
 * H5   : any stop / failure leaves SYNCING within 30s.
 */
public class Refresh extends JobService {

    // ===== frozen machine values (closed sets; NO display text here) =====
    // syncState: UNCONFIGURED / IDLE / SYNCING / SUCCESS / FAILED
    // A missing config is a FAILED attempt (NO_CONFIG); UNCONFIGURED/IDLE are
    // derived by the front-end and are never written here.
    private static final String ST_SYNCING = "SYNCING";
    private static final String ST_SUCCESS = "SUCCESS";
    private static final String ST_FAILED  = "FAILED";

    // syncErrorCode: 12 machine codes
    private static final String EC_OK                  = "OK";
    private static final String EC_NO_CONFIG          = "NO_CONFIG";
    private static final String EC_AUTH_FAILED        = "AUTH_FAILED";
    private static final String EC_NOT_FOUND          = "NOT_FOUND";
    private static final String EC_SERVER_ERROR       = "SERVER_ERROR";
    private static final String EC_TIMEOUT            = "TIMEOUT";
    private static final String EC_NETWORK_UNAVAILABLE = "NETWORK_UNAVAILABLE";
    private static final String EC_TLS_ERROR          = "TLS_ERROR";
    private static final String EC_REDIRECT           = "REDIRECT";
    private static final String EC_BAD_PAYLOAD        = "BAD_PAYLOAD";
    private static final String EC_INTERRUPTED        = "INTERRUPTED";
    private static final String EC_CONFIG_CHANGED     = "CONFIG_CHANGED";

    private static final int  CONNECT_TIMEOUT_MS = 12000;
    private static final int  READ_TIMEOUT_MS    = 12000;
    private static final long TOTAL_TIMEOUT_MS   = 28000L;  // ~30s, leaves margin for the 30s front-end fallback
    private static final long STALE_WINDOW_MS    = 30000L;
    private static final int  MAX_PAYLOAD_BYTES = 1024 * 1024;  // 1 MiB OOM guard
    private static final int  PERIODIC_JOB_ID   = 41;
    private static final int  MANUAL_JOB_ID     = 42;
    private static final String MAIN_KEY         = "totalAssetsExcludingAccumulatedGold";

    // ===== in-process concurrency control (no static state survives process death) =====
    private static final AtomicBoolean IN_FLIGHT = new AtomicBoolean(false);
    private static volatile SyncTask ACTIVE = null;   // newest attempt owns the state machine
    private static final ExecutorService EXEC =
            Executors.newCachedThreadPool(daemon("ttf-sync"));
    private static final ScheduledExecutorService WATCHDOG =
            Executors.newSingleThreadScheduledExecutor(daemon("ttf-watchdog"));

    /** One sync attempt. Ownership via ACTIVE == task + lastAttemptAtUtc stamp. */
    private static final class SyncTask {
        final JobParameters params;
        final String base, secret, stamp;
        final AtomicBoolean terminalWritten = new AtomicBoolean(false);
        final AtomicBoolean jobFinishedDone = new AtomicBoolean(false);
        volatile HttpsURLConnection conn;
        volatile Future<?> future;
        volatile ScheduledFuture<?> watchdog;
        SyncTask(JobParameters p, String b, String s, String t) {
            params = p; base = b; secret = s; stamp = t;
        }
    }

    // ===== JobService =====

    @Override
    public boolean onStartJob(JobParameters params) {
        if (WorkbenchConnection.active(this)) return false;
        SharedPreferences prefs = Widget.prefs(this);
        int jobId = params.getJobId();

        // Front-end beginSync() pre-sets SYNCING, and Widget.schedule() cancels
        // then unconditionally re-schedules manual job 42. So we must NOT skip
        // job 42 just because syncState==SYNCING, or manual refresh breaks forever.
        // Only the periodic job 41 yields, and only when a genuine in-process
        // attempt is in flight (AtomicBoolean + pending job 42 + fresh attempt).
        if (jobId == PERIODIC_JOB_ID && (prefs.getInt("fundPeriodMinutes", 60) == 0 || reallyInFlight(prefs)))
            return false;

        // Snapshot config at dispatch time (config-change race guard).
        final String base = prefs.getString("url", "");
        final String secret = prefs.getString("password", "");
        if (base.isEmpty() || secret.isEmpty()) {
            // Missing config = a failed attempt with NO_CONFIG; UNCONFIGURED is
            // derived by the front-end from url/password, so it is never stored.
            // snapshot / lastSuccessAtUtc are deliberately left untouched.
            prefs.edit().putString("syncState", ST_FAILED)
                        .putString("syncErrorCode", EC_NO_CONFIG).apply();
            Widget.render(this);
            return false;   // synchronous terminal, no async work
        }

        final String stamp = Instant.now().toString();   // UTC ISO, e.g. 2026-11-15T05:30:00Z
        final SyncTask task = new SyncTask(params, base, secret, stamp);
        ACTIVE = task;               // newer attempt takes over any older one
        IN_FLIGHT.set(true);

        // Dispatch: SYNCING + lastAttemptAtUtc + clear syncErrorCode.
        // snapshot / lastSuccessAtUtc are deliberately untouched here.
        prefs.edit().putString("syncState", ST_SYNCING)
                    .putString("lastAttemptAtUtc", stamp)
                    .putString("syncErrorCode", "").apply();

        task.future = EXEC.submit(() -> doSync(task));
        // Overall task timeout (~30s) with cancellation, not a bare Thread.
        // terminal() is ownership-guarded; cancelIo + complete ALWAYS run so the
        // job is guaranteed to be released (jobFinished) even when a newer job
        // has already taken over the state machine.
        task.watchdog = WATCHDOG.schedule(() -> {
            terminal(task, ST_FAILED, EC_TIMEOUT, null);
            cancelIo(task);
            complete(task, true);
        }, TOTAL_TIMEOUT_MS, TimeUnit.MILLISECONDS);
        return true;   // async; jobFinished() is called in complete()
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        SharedPreferences prefs = Widget.prefs(this);
        SyncTask task = ACTIVE;
        // Exact in-flight ownership: the stopped JobParameters must belong to the
        // task we currently own. Widget.schedule() does cancel(42)+reschedule(42);
        // if a newer job 42 already took over ACTIVE, we must NOT write over its
        // freshly written SYNCING. terminal() adds stamp + once-only guards.
        // Strict reference identity: JobService hands the SAME JobParameters
        // instance to onStartJob and onStopJob for one job. Comparing jobId is
        // unsafe because every manual refresh reuses id 42 - a late onStopJob
        // for the cancelled job would then be mistaken for the new job and
        // overwrite its freshly written SYNCING.
        boolean mine = task != null && task.params == params;
        if (mine) {
            // System already ended this job: never call jobFinished() for it.
            task.jobFinishedDone.set(true);
            cancelIo(task);
            terminal(task, ST_FAILED, EC_INTERRUPTED, null);
            complete(task, false);
        } else {
            // No owned in-flight task (newer job took over / process state lost).
            // Only back-fill a STALE SYNCING, never a fresh one; the front-end
            // recoverStaleSyncing() 30s fallback is the ultimate safety net.
            long started = parseMillis(prefs.getString("lastAttemptAtUtc", ""));
            if (ST_SYNCING.equals(prefs.getString("syncState", "")) &&
                (started == 0L || System.currentTimeMillis() - started > STALE_WINDOW_MS)) {
                prefs.edit().putString("syncState", ST_FAILED)
                            .putString("syncErrorCode", EC_INTERRUPTED).apply();
            }
        }
        Widget.render(this);   // also triggers the front-end stale fallback
        return false;
    }

    // ===== core sync =====

    private void doSync(SyncTask task) {
        SharedPreferences prefs = Widget.prefs(this);
        HttpsURLConnection conn = null;
        try {
            if (ACTIVE != task) return;                     // superseded, drop quietly
            if (!networkAvailable()) { fail(task, EC_NETWORK_UNAVAILABLE); return; }

            // D6：历史配置可能已带目录或文件名，统一归一化后再拼 snapshot.json。
            // task.base 保持原值，configChanged() 仍按用户配置原文比较。
            conn = (HttpsURLConnection) new URL(AssetMath.snapshotUrl(task.base)).openConnection();
            task.conn = conn;
            conn.setInstanceFollowRedirects(false);         // 3xx must surface as REDIRECT
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("Authorization", "Basic " + Base64.encodeToString(
                    ("widget:" + task.secret).getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP));

            int code = conn.getResponseCode();
            if (code == 401) { fail(task, EC_AUTH_FAILED); return; }
            if (code == 404) { fail(task, EC_NOT_FOUND); return; }
            if (code >= 500) { fail(task, EC_SERVER_ERROR); return; }  // includes 503
            if (code >= 300 && code < 400) { fail(task, EC_REDIRECT); return; }
            if (code >= 400) { fail(task, EC_AUTH_FAILED); return; }   // other 4xx
            if (code != 200) { fail(task, EC_SERVER_ERROR); return; }

            // P0-01: stream to EOF, 1 MiB ceiling -> BAD_PAYLOAD on overflow.
            String body;
            try (InputStream in = conn.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] chunk = new byte[8192];
                int n;
                while ((n = in.read(chunk)) != -1) {
                    if (out.size() + n > MAX_PAYLOAD_BYTES) {
                        fail(task, EC_BAD_PAYLOAD);
                        return;
                    }
                    out.write(chunk, 0, n);
                }
                body = new String(out.toByteArray(), StandardCharsets.UTF_8);
            }

            JSONObject j;
            try { j = new JSONObject(body); }
            catch (Exception e) { fail(task, EC_BAD_PAYLOAD); return; }
            if (!validate(j)) { fail(task, EC_BAD_PAYLOAD); return; }

            // Before committing any result: ownership + config-change race
            // (url/password snapshotted at dispatch, re-read here).
            if (ACTIVE != task) return;                     // a newer job owns SYNCING
            if (!task.stamp.equals(prefs.getString("lastAttemptAtUtc", ""))) return;
            if (configChanged(task)) {
                terminal(task, ST_FAILED, EC_CONFIG_CHANGED, null);  // drop this result
                return;
            }

            // Success: snapshot + SUCCESS + lastSuccessAtUtc + OK.
            j.remove("bankFundFlows");
            j.remove("bankFundFlowsComplete");
            terminal(task, ST_SUCCESS, EC_OK, j.toString());

        } catch (SocketTimeoutException e) {
            fail(task, EC_TIMEOUT);
        } catch (SSLException e) {
            fail(task, EC_TLS_ERROR);
        } catch (UnknownHostException e) {
            fail(task, EC_NETWORK_UNAVAILABLE);
        } catch (IOException e) {
            fail(task, classify(e));
        } catch (Exception e) {
            fail(task, classify(e));
        } finally {
            disconnectQuietly(conn);
            Widget.render(this);
            complete(task, true);
        }
    }

    /**
     * R3：只保留两个核心必填项（总资产 + 采集时间），其余字段缺失或格式异常
     * 一律按 null 降级，交给 Metrics.safeValue 逐项显示「—」。Metrics.KEYS 冻结不变。
     */
    static boolean validate(JSONObject j) {
        if (j == null) return false;
        // currency 若存在且明确写了其它币种则拒绝；缺失/为 null 时按未知降级。
        if (j.has("currency") && !j.isNull("currency")
                && !"CNY".equals(j.optString("currency", ""))) return false;

        String total = AssetMath.snapshotTotal(j.opt(MAIN_KEY));
        if (total == null) return false;
        String fetched = j.optString("fetchedAtUtc", "");
        if (fetched.trim().isEmpty()) return false;
        // 与 Metrics.utcMillis 的多格式容错保持一致（Instant / Offset / Local）。
        if (Metrics.utcMillis(fetched) == 0L) return false;

        try {
            j.put(MAIN_KEY, total);
            return true;
        } catch (JSONException ignored) {
            return false;
        }
    }

    // ===== terminal state writers (single source of truth) =====

    /**
     * Shortcut for a failed attempt; snapshot/lastSuccessAtUtc stay untouched.
     * A config change during the attempt wins over the raw transport code: the
     * result is void and must be re-fetched with the new config.
     */
    private void fail(SyncTask task, String code) {
        if (configChanged(task)) code = EC_CONFIG_CHANGED;
        terminal(task, ST_FAILED, code, null);
    }

    /** Config-change race: re-read url/password and compare with the snapshot. */
    private boolean configChanged(SyncTask task) {
        SharedPreferences p = Widget.prefs(this);
        return !task.base.equals(p.getString("url", "")) ||
               !task.secret.equals(p.getString("password", ""));
    }

    /**
     * Write a terminal state ONLY if this attempt still owns the state machine.
     * Ownership = ACTIVE == task (in-flight) + lastAttemptAtUtc stamp match.
     * Guards are checked BEFORE consuming the once-only flag, so a rejected
     * writer never blocks a later legitimate one.
     */
    private boolean terminal(SyncTask task, String state, String code, String snapshot) {
        if (ACTIVE != task || WorkbenchConnection.active(this)) return false;
        SharedPreferences p = Widget.prefs(this);
        if (!task.stamp.equals(p.getString("lastAttemptAtUtc", ""))) return false;
        if (!task.terminalWritten.compareAndSet(false, true)) return false;

        SharedPreferences.Editor e = p.edit()
                .putString("syncState", state)
                .putString("syncErrorCode", code);
        if (ST_SUCCESS.equals(state) && snapshot != null) {
            e.putString("snapshot", snapshot);
            e.putString("lastSuccessAtUtc", Instant.now().toString());
        }
        // On failure we NEVER put/remove snapshot or lastSuccessAtUtc.
        e.apply();
        return true;
    }

    /** Finish the job once, cancel watchdog, release in-flight only if still owner. */
    private void complete(SyncTask task, boolean callJobFinished) {
        if (callJobFinished && task.jobFinishedDone.compareAndSet(false, true)) {
            jobFinished(task.params, false);
        }
        if (task.watchdog != null) task.watchdog.cancel(false);
        if (ACTIVE == task) {
            ACTIVE = null;
            IN_FLIGHT.set(false);
        }
    }

    // ===== helpers =====

    /**
     * Three-signal combination: in-process AtomicBoolean inFlight + a live owned
     * task + a fresh lastAttemptAtUtc, corroborated by JobScheduler.getPendingJob(42).
     * Static state resets on process death, so this can NEVER be a stale residue
     * from an older process (that case is the front-end 30s fallback's job).
     * Only the periodic job 41 yields here; manual job 42 is always allowed.
     */
    private boolean reallyInFlight(SharedPreferences p) {
        if (!IN_FLIGHT.get() || ACTIVE == null) return false;
        String attempt = p.getString("lastAttemptAtUtc", "");
        long started = parseMillis(attempt);
        if (started <= 0L || System.currentTimeMillis() - started >= STALE_WINDOW_MS) return false;
        JobScheduler js = getSystemService(JobScheduler.class);
        boolean manualPending = js != null && js.getPendingJob(MANUAL_JOB_ID) != null;
        return manualPending || ACTIVE.stamp.equals(attempt);
    }

    private boolean networkAvailable() {
        try {
            ConnectivityManager cm =
                    (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;                    // unknown -> rely on exception mapping
            android.net.Network net = cm.getActiveNetwork();
            if (net == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(net);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (RuntimeException e) {
            return true;
        }
    }

    /** Inspect the cause chain for wrapped SSL / timeout / DNS / bad-URL causes. */
    private static String classify(Throwable t) {
        for (Throwable c = t; c != null && c != c.getCause(); c = c.getCause()) {
            if (c instanceof SocketTimeoutException) return EC_TIMEOUT;
            if (c instanceof java.io.InterruptedIOException) return EC_TIMEOUT;
            if (c instanceof SSLException) return EC_TLS_ERROR;
            if (c instanceof UnknownHostException) return EC_NETWORK_UNAVAILABLE;
            if (c instanceof MalformedURLException) return EC_BAD_PAYLOAD;
        }
        return EC_NETWORK_UNAVAILABLE;
    }

    private static long parseMillis(String iso) {
        // R9：统一复用 Metrics.utcMillis 的三种 ISO 容错，不再只认 Instant.parse。
        return Metrics.utcMillis(iso);
    }

    private static void cancelIo(SyncTask task) {
        disconnectQuietly(task.conn);
        Future<?> f = task.future;
        if (f != null) f.cancel(true);
    }

    /** Best-effort socket release from a cleanup path; never propagates. */
    private static void disconnectQuietly(HttpsURLConnection c) {
        if (c == null) return;
        try { c.disconnect(); }
        catch (RuntimeException releaseFailure) {
            // a stale socket release must never abort a terminal-state write
        }
    }

    private static ThreadFactory daemon(final String name) {
        return r -> {
            Thread t = new Thread(r, name);
            t.setDaemon(true);
            return t;
        };
    }
}
