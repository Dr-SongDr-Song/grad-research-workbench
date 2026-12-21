package local.ttfwidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** One connection for fund snapshots, asset history and agenda read/write. */
final class WorkbenchConnection {
    private static final String KEY = "workbench_sync_key_v1";
    static final String ADDRESS = "workbenchAddress";
    static final String ACTIVE = "workbenchUnified";
    private static final String SENT = "workbenchSent", CACHE = "workbenchCache";
    private static final int LIMIT = 8 * 1024 * 1024;
    private static final byte[] REQUEST = bytes("research-workbench-sync-v1:request");
    private static final byte[] RESPONSE = bytes("research-workbench-sync-v1:response");
    private static final SecureRandom RANDOM = new SecureRandom();

    final String address, password;

    private WorkbenchConnection(String address, String password) {
        this.address = address;
        this.password = password;
    }

    static boolean active(Context context) { return Widget.prefs(context).getBoolean(ACTIVE, false); }

    static String normalize(String raw) throws Exception {
        URI uri = new URI(raw.trim());
        if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null
                || uri.getQuery() != null || uri.getFragment() != null
                || !(uri.getPath().isEmpty() || "/".equals(uri.getPath())
                    || "/agenda.json".equals(uri.getPath()) || "/snapshot.json".equals(uri.getPath())))
            throw new IllegalArgumentException("HTTPS origin required");
        return new URI("https", null, uri.getHost(), uri.getPort(), null, null, null).toString();
    }

    static String addressHint(Context context) {
        String address = Widget.prefs(context).getString(ADDRESS, "");
        if (!address.isEmpty()) return address;
        try { return normalize(ResearchAgenda.store(context).getString("url", "")); }
        catch (Exception ignored) { return ""; }
    }

    static void pair(Context context, String address, String password) throws Exception {
        BankStore.writeEncrypted(context, KEY, new JSONArray().put(password));
        Widget.prefs(context).edit().putBoolean(ACTIVE, true).putString(ADDRESS, address)
            .remove(SENT).remove(CACHE).apply();
        ResearchAgenda.store(context).edit().putString("url", address + "/agenda.json").apply();
        AssetSync.activateWorkbench(context);
        Widget.ensurePeriodic(context);
        AgendaSync.configure(context);
        AssetSync.request(context, true);
    }

    static WorkbenchConnection current(Context context) throws Exception {
        String address = Widget.prefs(context).getString(ADDRESS, "");
        String password = BankStore.readEncrypted(context, KEY).optString(0);
        if (address.isEmpty() || !AssetSync.validPair(password)) throw new IllegalStateException("Connection missing");
        return new WorkbenchConnection(address, password);
    }

    boolean matches(Context context) throws Exception {
        if (!active(context)) return false;
        WorkbenchConnection other = current(context);
        return address.equals(other.address) && password.equals(other.password);
    }

    static String sync(Context context) throws Exception {
        WorkbenchConnection client = current(context);
        SharedPreferences prefs = Widget.prefs(context);
        SharedPreferences agendaPrefs = ResearchAgenda.store(context);
        long agendaGeneration = agendaPrefs.getLong("editGeneration", 0L);
        JSONObject local = ArchiveHistory.phoneHistory(context);
        String digest = AssetSync.hash(bytes(local.toString()));
        String date = Instant.now().toString();
        JSONObject body = new JSONObject().put("format", "workbench-sync-request-v1")
            .put("operation", "sync").put("sentAt", date).put("cacheHash", prefs.getString(CACHE, ""));
        if (!digest.equals(prefs.getString(SENT, ""))) body.put("history", local.put("exportedAt", date));
        JSONObject reply = client.send(body);
        if (Thread.currentThread().isInterrupted() || !client.matches(context)) return "同步连接已更改";
        String cacheHash = reply.getString("cacheHash");
        if (!cacheHash.matches("[a-f0-9]{64}")) throw new IllegalArgumentException("Invalid cache");
        if (reply.has("cache")) ArchiveHistory.importCache(context, reply.getJSONObject("cache"));
        SharedPreferences.Editor edit = prefs.edit().putString(SENT, digest).putString(CACHE, cacheHash);
        JSONObject fund = reply.optJSONObject("fund");
        boolean hasFund = fund != null && Refresh.validate(fund);
        if (hasFund) {
            fund.remove("bankFundFlows");
            fund.remove("bankFundFlowsComplete");
            edit.putString("snapshot", fund.toString()).putString("syncState", Metrics.ST_SUCCESS)
                .putString("syncErrorCode", "").putString("lastSuccessAtUtc", fund.getString("fetchedAtUtc"));
        }
        edit.apply();
        JSONObject agenda = reply.optJSONObject("agenda");
        boolean hasAgenda = agenda != null && AgendaRange.windowMatches(agenda.optString("firstDay"),
            agenda.optString("lastDay")) && agenda.optJSONArray("events") != null;
        if (hasAgenda && agendaGeneration == agendaPrefs.getLong("editGeneration", 0L)) {
            SharedPreferences.Editor agendaEdit = agendaPrefs.edit().putString("status", Metrics.TXT_SUCCESS);
            ResearchAgenda.cacheSnapshot(agendaEdit, agenda);
            agendaEdit.apply();
        }
        if (hasAgenda && hasFund) return "资产与日程已同步";
        return hasAgenda ? "日程和资产历史已同步，等待基金快照" : "资产已同步，等待日程";
    }

    JSONObject edit(JSONObject change) throws Exception {
        return send(new JSONObject().put("format", "workbench-sync-request-v1").put("operation", "edit")
            .put("sentAt", Instant.now().toString()).put("edit", change));
    }

    private JSONObject send(JSONObject request) throws Exception {
        byte[] secret = Base64.decode(password, Base64.URL_SAFE);
        byte[] nonce = new byte[12];
        RANDOM.nextBytes(nonce);
        byte[] body = AssetSync.crypto(Cipher.ENCRYPT_MODE, secret, REQUEST, nonce, new byte[0], bytes(request.toString()));
        if (body.length + 13 > LIMIT) throw new IllegalArgumentException("Request too large");
        byte[] packet = new byte[body.length + 13];
        packet[0] = 1;
        System.arraycopy(nonce, 0, packet, 1, nonce.length);
        System.arraycopy(body, 0, packet, 13, body.length);
        HttpsURLConnection connection = (HttpsURLConnection) new URL(address + "/workbench-sync").openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(20000);
            connection.setUseCaches(false);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/octet-stream");
            connection.setFixedLengthStreamingMode(packet.length);
            try (OutputStream stream = connection.getOutputStream()) { stream.write(packet); }
            int status = connection.getResponseCode();
            if (status != 200) throw new HttpStatus(status);
            byte[] reply;
            try (InputStream stream = connection.getInputStream()) { reply = AssetSync.read(stream); }
            if (reply.length < 29 || reply[0] != 1) throw new IllegalArgumentException("Invalid reply");
            byte[] plain = AssetSync.crypto(Cipher.DECRYPT_MODE, secret, RESPONSE, Arrays.copyOfRange(reply, 1, 13),
                nonce, Arrays.copyOfRange(reply, 13, reply.length));
            JSONObject decoded = new JSONObject(new String(plain, StandardCharsets.UTF_8));
            if (!"workbench-sync-response-v1".equals(decoded.optString("format")))
                throw new IllegalArgumentException("Invalid reply");
            return decoded;
        } finally { connection.disconnect(); }
    }

    static final class HttpStatus extends Exception {
        final int status;
        HttpStatus(int status) { this.status = status; }
    }

    private static byte[] bytes(String value) { return value.getBytes(StandardCharsets.UTF_8); }
}
