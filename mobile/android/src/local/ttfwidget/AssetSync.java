package local.ttfwidget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** The agenda address provides transport. An independent pairing key protects the asset payload. */
public final class AssetSync extends JobService {
    private static final int PERIODIC = 56, MANUAL = 57, LIMIT = 8 * 1024 * 1024;
    private static final String KEY = "asset_sync_pairing_v1";
    static final String STATUS = "assetSyncStatus";
    private static final String ENABLED = "assetSyncEnabled";
    private static final String SCOPE = "assetSyncScope", SENT = "assetSyncSent", CACHE = "assetSyncCacheHash";
    private static final byte[] REQUEST = bytes("asset-history-sync-v1:request");
    private static final byte[] RESPONSE = bytes("asset-history-sync-v1:response");
    private static final SecureRandom RANDOM = new SecureRandom();
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<JobParameters, Future<?>> active = new HashMap<>();

    static boolean enabled(Context c) { return Widget.prefs(c).getBoolean(ENABLED, false); }

    static void activateWorkbench(Context c) {
        Widget.prefs(c).edit().putBoolean(ENABLED, true).apply();
        configure(c);
    }

    static boolean validPair(String code) {
        if (!code.matches("[A-Za-z0-9_-]{43}")) return false;
        try { return Base64.decode(code, Base64.URL_SAFE).length == 32; }
        catch (IllegalArgumentException invalid) { return false; }
    }

    static void pair(Context c, String code) throws Exception {
        BankStore.writeEncrypted(c, KEY, new JSONArray().put(code));
        Widget.prefs(c).edit().putBoolean(ENABLED, true).remove(SCOPE).remove(SENT).remove(CACHE).apply();
        configure(c);
        request(c, true);
    }

    static void disable(Context c) {
        Widget.prefs(c).edit().putBoolean(ENABLED, false).remove(STATUS).remove(SCOPE).remove(SENT).remove(CACHE).apply();
        c.getSystemService(JobScheduler.class).cancel(MANUAL);
        configure(c);
    }

    private static boolean available(Context c) {
        return enabled(c) && !ResearchAgenda.store(c).getString("url", "").isEmpty();
    }

    static void configure(Context c) {
        JobScheduler scheduler = c.getSystemService(JobScheduler.class);
        if (!available(c)) {
            scheduler.cancel(PERIODIC);
            scheduler.cancel(MANUAL);
        } else if (scheduler.getPendingJob(PERIODIC) == null) {
            scheduler.schedule(new JobInfo.Builder(PERIODIC, new ComponentName(c, AssetSync.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(30 * 60_000L).build());
        }
    }

    static void request(Context c, boolean showStatus) {
        if (!available(c)) return;
        JobScheduler scheduler = c.getSystemService(JobScheduler.class);
        if (scheduler.getPendingJob(MANUAL) != null) return;
        int result = scheduler.schedule(new JobInfo.Builder(MANUAL, new ComponentName(c, AssetSync.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
        if (showStatus) Widget.prefs(c).edit().putString(STATUS, result == JobScheduler.RESULT_SUCCESS
            ? "等待网络同步" : "无法安排同步，请重试").apply();
    }

    @Override public boolean onStartJob(JobParameters params) {
        if (!available(this)) return false;
        active.put(params, worker.submit(() -> {
            String message;
            try {
                message = WorkbenchConnection.active(this) ? WorkbenchConnection.sync(this) : synchronize();
            } catch (WorkbenchConnection.HttpStatus failure) {
                message = failure.status == 403 ? "工作台同步密码不正确"
                    : failure.status == 404 ? "请确认电脑已启动科研工作台的外网同步"
                    : failure.status == 400 ? "工作台拒绝同步，请核对两端时间" : "电脑暂不可达，等待下次同步";
            } catch (Exception failure) {
                message = "电脑暂不可达，等待下次同步";
            }
            String status = message;
            main.post(() -> {
                if (active.remove(params) == null) return;
                if (enabled(this)) Widget.prefs(this).edit().putString(STATUS, status).apply();
                Widget.render(this);
                jobFinished(params, false);
            });
        }));
        return true;
    }

    private String synchronize() throws Exception {
        String address = ResearchAgenda.store(this).getString("url", "");
        URL origin = new URL(address);
        if (!"https".equals(origin.getProtocol()) || origin.getUserInfo() != null) return "请设置日程 HTTPS 地址";
        URL endpoint = new URL(origin, "/asset-history-sync");
        String code = BankStore.readEncrypted(this, KEY).optString(0);
        if (!validPair(code)) return "需要重新配对";
        byte[] secret = Base64.decode(code, Base64.URL_SAFE);
        SharedPreferences prefs = Widget.prefs(this);
        String scope = hash(bytes(endpoint.toString() + "\n" + code));
        boolean sameScope = scope.equals(prefs.getString(SCOPE, ""));
        JSONObject local = ArchiveHistory.phoneHistory(this);
        String digest = hash(bytes(local.toString()));
        String sentAt = Instant.now().toString();
        JSONObject request = new JSONObject().put("format", "asset-sync-request-v1").put("sentAt", sentAt)
            .put("cacheHash", sameScope ? prefs.getString(CACHE, "") : "");
        if (!sameScope || !digest.equals(prefs.getString(SENT, ""))) request.put("history", local.put("exportedAt", sentAt));
        byte[] nonce = new byte[12];
        RANDOM.nextBytes(nonce);
        byte[] payload = crypto(Cipher.ENCRYPT_MODE, secret, REQUEST, nonce, new byte[0], bytes(request.toString()));
        if (payload.length + 13 > LIMIT) return "历史文件过大，请用文件导入";
        byte[] packet = new byte[payload.length + 13];
        packet[0] = 1;
        System.arraycopy(nonce, 0, packet, 1, nonce.length);
        System.arraycopy(payload, 0, packet, 13, payload.length);

        HttpsURLConnection connection = (HttpsURLConnection) endpoint.openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(20000);
            connection.setUseCaches(false);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/octet-stream");
            connection.setFixedLengthStreamingMode(packet.length);
            try (OutputStream body = connection.getOutputStream()) { body.write(packet); }
            int result = connection.getResponseCode();
            if (result == 403 || result == 401) return "配对失败，请检查电脑配对码";
            if (result == 404) return "请在电脑打开日程同步并生成资产配对码";
            if (result == 400) return "电脑拒绝同步，请核对两端时间";
            if (result != 200) return "电脑暂不可达，等待下次同步";
            byte[] reply;
            try (InputStream in = connection.getInputStream()) { reply = read(in); }
            if (reply.length < 29 || reply[0] != 1) throw new IllegalArgumentException("Invalid reply");
            byte[] plain = crypto(Cipher.DECRYPT_MODE, secret, RESPONSE, Arrays.copyOfRange(reply, 1, 13),
                nonce, Arrays.copyOfRange(reply, 13, reply.length));
            JSONObject decoded = new JSONObject(new String(plain, StandardCharsets.UTF_8));
            String digestOnPc = decoded.getString("cacheHash");
            if (!"asset-sync-response-v1".equals(decoded.getString("format")) || !digestOnPc.matches("[a-f0-9]{64}"))
                throw new IllegalArgumentException("Invalid reply");
            if (Thread.currentThread().isInterrupted() || !enabled(this)
                    || !address.equals(ResearchAgenda.store(this).getString("url", ""))
                    || !code.equals(BankStore.readEncrypted(this, KEY).optString(0))) return "同步连接已更改";
            if (decoded.has("cache")) ArchiveHistory.importCache(this, decoded.getJSONObject("cache"));
            prefs.edit().putString(SCOPE, scope).putString(SENT, digest).putString(CACHE, digestOnPc).apply();
            return "已同步 " + java.time.LocalTime.now(Widget.ZONE).format(java.time.format.DateTimeFormatter.ofPattern("HH:mm"));
        } finally {
            connection.disconnect();
        }
    }

    static byte[] crypto(int mode, byte[] secret, byte[] label, byte[] nonce, byte[] binding, byte[] data)
            throws Exception {
        MessageDigest derive = MessageDigest.getInstance("SHA-256");
        derive.update(label);
        derive.update((byte) 0);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode, new SecretKeySpec(derive.digest(secret), "AES"), new GCMParameterSpec(128, nonce));
        cipher.updateAAD(label);
        if (binding.length > 0) cipher.updateAAD(binding);
        return cipher.doFinal(data);
    }

    static byte[] read(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] block = new byte[8192];
        for (int count; (count = in.read(block)) != -1;) {
            if (out.size() + count > LIMIT) throw new IllegalArgumentException("Reply too large");
            out.write(block, 0, count);
        }
        return out.toByteArray();
    }

    private static byte[] bytes(String value) { return value.getBytes(StandardCharsets.UTF_8); }

    static String hash(byte[] data) throws Exception {
        byte[] raw = MessageDigest.getInstance("SHA-256").digest(data);
        StringBuilder text = new StringBuilder(raw.length * 2);
        for (byte value : raw) text.append(Character.forDigit((value & 255) >>> 4, 16))
            .append(Character.forDigit(value & 15, 16));
        return text.toString();
    }

    @Override public boolean onStopJob(JobParameters params) {
        Future<?> task = active.remove(params);
        if (task != null) task.cancel(true);
        return params.getJobId() == MANUAL && enabled(this);
    }

    @Override public void onDestroy() { worker.shutdownNow(); super.onDestroy(); }
}
