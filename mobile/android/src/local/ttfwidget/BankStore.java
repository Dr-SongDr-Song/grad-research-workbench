package local.ttfwidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

/** 仅存储脱敏卡尾号及余额，AES-GCM 密钥位于 Android Keystore；不保存微信消息原文。 */
final class BankStore {
    private static final String ALIAS = "ttfund.bank.local.v1";
    private static final String PREF = "bank_store";
    private static final String DATA = "encrypted_accounts";
    private static final String DAILY = "daily_balances:";
    static final BigDecimal MAX_BALANCE = new BigDecimal("1000000000000");
    static final long STALE_MS = 24L * 60L * 60L * 1000L;

    static final class Account {
        final String bank, tail, balance, source;
        final long effectiveAt, observedAt;
        final String eventKey;
        Account(String bank, String tail, String balance, String source,
                long effectiveAt, long observedAt, String eventKey) {
            this.bank = bank; this.tail = tail; this.balance = balance; this.source = source;
            this.effectiveAt = effectiveAt; this.observedAt = observedAt; this.eventKey = eventKey;
        }
        String id() { return AssetMath.bankAccountKey(bank, tail); }
    }

    static synchronized List<Account> all(Context context) throws Exception {
        return decode(context);
    }

    enum WriteResult { UPDATED, ALREADY_CURRENT, CONFLICT }

    /** 新短信可以覆盖任何旧记录（含手动校准）；旧记录不能反过来压住新短信。 */
    private static boolean isSms(Account a) { return "银行短信".equals(a.source); }

    static boolean put(Context c, Account next) throws Exception {
        return putWithResult(c, next) == WriteResult.UPDATED;
    }

    static synchronized WriteResult putWithResult(Context c, Account next) throws Exception {
        validate(next);
        List<Account> accounts = decode(c);
        int index = 0;
        for (; index < accounts.size(); index++) {
            Account old = accounts.get(index);
            if (!old.id().equals(next.id())) continue;
            if (next.eventKey.equals(old.eventKey)) return WriteResult.ALREADY_CURRENT;
            boolean nextSms = isSms(next), oldSms = isSms(old);
            if (AssetMath.olderBalance(next.effectiveAt, nextSms, old.effectiveAt, oldSms))
                return WriteResult.ALREADY_CURRENT;
            if (nextSms && oldSms && next.effectiveAt == old.effectiveAt) {
                if (new BigDecimal(next.balance).compareTo(new BigDecimal(old.balance)) == 0)
                    return WriteResult.ALREADY_CURRENT;
                if (AssetMath.bankKind(next.bank) == 1)
                    c.getSharedPreferences("bank_flags", 0).edit().putBoolean("boc_ambiguous", true).apply();
                return WriteResult.CONFLICT;
            }
            break;
        }
        if (index == accounts.size()) accounts.add(next);
        else accounts.set(index, next);
        encode(c, accounts);
        try { recordDailyBalances(c, accounts, System.currentTimeMillis()); }
        catch (Exception ignored) { /* The current balance has already been committed. */ }
        if (AssetMath.bankKind(next.bank) == 1 && "手动核实".equals(next.source))
            c.getSharedPreferences("bank_flags", 0).edit()
                .putBoolean("boc_ambiguous", false).putBoolean("boc_pending", false).apply();
        notifyUi(c);
        return WriteResult.UPDATED;
    }

    static synchronized void remove(Context c, String bank, String tail) throws Exception {
        List<Account> accounts = decode(c);
        for (int i = accounts.size() - 1; i >= 0; i--)
            if (accounts.get(i).id().equals(AssetMath.bankAccountKey(bank, tail))) accounts.remove(i);
        encode(c, accounts);
        notifyUi(c);
    }

    static synchronized void recordDailyBalances(Context context, long now) throws Exception {
        recordDailyBalances(context, decode(context), now);
    }

    private static void recordDailyBalances(Context context, List<Account> accounts, long now) throws Exception {
        if (accounts.isEmpty()) return;
        String date = AssetHistory.today(now).toString();
        String key = DAILY + date;
        JSONArray previous = readEncrypted(context, key);
        java.util.Map<String, JSONObject> rows = new java.util.TreeMap<>();
        for (int i = 0; i < previous.length(); i++) {
            JSONObject row = previous.getJSONObject(i);
            rows.put(row.getString("id"), row);
        }
        boolean changed = false;
        for (Account account : accounts) {
            JSONObject row = rows.get(account.id());
            if (row != null && account.balance.equals(row.getString("amount"))
                    && account.effectiveAt == row.getLong("effectiveAt")) continue;
            rows.put(account.id(), new JSONObject().put("id", account.id()).put("date", date)
                .put("bank", account.bank).put("tail", account.tail).put("amount", account.balance)
                .put("effectiveAt", account.effectiveAt).put("recordedAt", now));
            changed = true;
        }
        if (changed) writeEncrypted(context, key, new JSONArray(rows.values()));
    }

    static synchronized JSONArray archiveBalances(Context context) throws Exception {
        JSONArray result = new JSONArray();
        for (String key : new java.util.TreeSet<>(context.getSharedPreferences(PREF, 0).getAll().keySet())) {
            if (!key.startsWith(DAILY)) continue;
            JSONArray rows = readEncrypted(context, key);
            for (int i = 0; i < rows.length(); i++) result.put(rows.getJSONObject(i));
        }
        return result;
    }

    static BigDecimal total(List<Account> accounts) {
        BigDecimal sum = BigDecimal.ZERO;
        for (Account a : accounts) sum = sum.add(new BigDecimal(a.balance));
        return sum;
    }

    static String fmt(BigDecimal amount) {
        return String.format(java.util.Locale.CHINA, "%,.2f 元", amount);
    }

    static boolean isStale(Account a, long now) { return a.observedAt <= 0 || a.effectiveAt <= 0 || now - Math.min(a.effectiveAt, a.observedAt) > STALE_MS; }

    private static void validate(Account a) {
        if (a == null || a.bank == null || !a.bank.matches("[\\p{IsHan}A-Za-z ]{2,24}")
                || a.tail == null || !a.tail.matches("[0-9]{4}"))
            throw new IllegalArgumentException("银行名称或卡尾号不合法");
        BigDecimal v = new BigDecimal(a.balance);
        if (v.scale() > 2 || v.signum() < 0 || v.compareTo(MAX_BALANCE) > 0)
            throw new IllegalArgumentException("余额不合法");
        if (a.effectiveAt <= 0 || a.observedAt <= 0 || a.eventKey == null || a.eventKey.length() > 300)
            throw new IllegalArgumentException("时间或交易标识不合法");
    }

    private static List<Account> decode(Context c) throws Exception {
        JSONArray array = readEncrypted(c, DATA);
        java.util.Map<String, Account> accounts = new java.util.LinkedHashMap<>();
        for (int i = 0; i < array.length(); i++) {
            JSONObject j = array.getJSONObject(i);
            Account entry = new Account(j.getString("bank"), j.getString("tail"), j.getString("balance"),
                j.getString("source"), j.getLong("effectiveAt"), j.getLong("observedAt"),
                j.getString("eventKey"));
            Account previous = accounts.get(entry.id());
            if (previous == null || (!AssetMath.olderBalance(entry.effectiveAt, isSms(entry),
                    previous.effectiveAt, isSms(previous))
                    && (entry.effectiveAt != previous.effectiveAt || isSms(entry) != isSms(previous)
                        || entry.observedAt >= previous.observedAt)))
                accounts.put(entry.id(), entry);
        }
        return new ArrayList<>(accounts.values());
    }

    private static void encode(Context c, List<Account> accounts) throws Exception {
        JSONArray array = new JSONArray();
        for (Account a : accounts) {
            JSONObject j = new JSONObject();
            j.put("bank", a.bank); j.put("tail", a.tail); j.put("balance", a.balance);
            j.put("source", a.source); j.put("effectiveAt", a.effectiveAt);
            j.put("observedAt", a.observedAt); j.put("eventKey", a.eventKey);
            array.put(j);
        }
        writeEncrypted(c, DATA, array);
    }

    static synchronized JSONArray readEncrypted(Context c, String keyName) throws Exception {
        String encrypted = c.getSharedPreferences(PREF, 0).getString(keyName, "");
        if (encrypted.isEmpty()) return new JSONArray();
        byte[] raw = Base64.decode(encrypted, Base64.NO_WRAP);
        if (raw.length < 29) throw new IOException("银行卡数据损坏");
        byte[] iv = java.util.Arrays.copyOfRange(raw, 0, 12);
        byte[] ct = java.util.Arrays.copyOfRange(raw, 12, raw.length);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
        return new JSONArray(new String(cipher.doFinal(ct), StandardCharsets.UTF_8));
    }

    static synchronized void writeEncrypted(Context c, String keyName, JSONArray array) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = cipher.getIV();
        byte[] enc = cipher.doFinal(array.toString().getBytes(StandardCharsets.UTF_8));
        byte[] raw = new byte[iv.length + enc.length];
        System.arraycopy(iv, 0, raw, 0, iv.length);
        System.arraycopy(enc, 0, raw, iv.length, enc.length);
        // commit() ensures bank balance can be recovered even if process is killed after the event.
        if (!c.getSharedPreferences(PREF, 0).edit().putString(keyName, Base64.encodeToString(raw, Base64.NO_WRAP)).commit())
            throw new IOException("无法保存余额");
    }

    private static SecretKey key() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return generator.generateKey();
    }

    static void notifyUi(Context c) {
        Widget.prefs(c).edit().putLong("bankUiVersion", System.currentTimeMillis()).apply();
        Widget.render(c);
    }
}



