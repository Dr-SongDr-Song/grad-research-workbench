package local.ttfwidget;

import android.content.BroadcastReceiver;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.CancellationSignal;
import android.os.OperationCanceledException;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Set;
import java.util.Map;
import local.ttfwidget.bank.BankSmsParser;

/**
 * 银行动账短信：新短信自动更新余额，也支持主动扫描收件箱补录当前余额。
 *
 * 只把「银行 + 尾号 + 交易后余额」写入本机加密存储，不保存短信原文、不上传。
 */
public final class SmsReceiver extends BroadcastReceiver {
    private static final String ACTION = "android.provider.Telephony.SMS_RECEIVED";
    private static final DateTimeFormatter DIAGNOSTIC_TIME =
        DateTimeFormatter.ofPattern("MM-dd HH:mm").withZone(Widget.ZONE);

    @Override public void onReceive(Context c, Intent intent) {
        if (intent == null || !ACTION.equals(intent.getAction())) return;
        if (!Widget.prefs(c).getBoolean("bankCaptureEnabled", true)) return;
        SmsMessage[] parts;
        try { parts = Telephony.Sms.Intents.getMessagesFromIntent(intent); }
        catch (Throwable t) { return; }
        if (parts == null || parts.length == 0) return;

        StringBuilder body = new StringBuilder(512);
        String address = null;
        long timestamp = 0L;
        for (SmsMessage m : parts) {
            if (m == null) continue;
            if (address == null) address = m.getOriginatingAddress();
            if (timestamp == 0L) timestamp = m.getTimestampMillis();
            String text = m.getMessageBody();
            if (text != null) body.append(text);
        }
        if (body.length() == 0) return;

        BankSmsParser.Result r = BankSmsParser.parse(body.toString(), address);
        if (!r.hit) return;
        long at = timestamp > 0L ? timestamp : System.currentTimeMillis();
        String key = balanceKey(r, at);
        SharedPreferences p = Widget.prefs(c);
        if (key.equals(p.getString("bankNoticeKey", ""))
                && System.currentTimeMillis() - p.getLong("bankNoticeAt", 0L) < 60_000L) return;

        boolean wrote = false;
        String note = r.note;
        if (r.canWriteBalance()) {
            BankStore.Account account = new BankStore.Account(r.bank, r.tail, r.balance,
                "银行短信", at, System.currentTimeMillis(), balanceKey(r, at));
            try {
                BankStore.WriteResult result = BankStore.putWithResult(c, account);
                wrote = result == BankStore.WriteResult.UPDATED;
                note = wrote ? "已从短信更新 " + r.bank + " 尾号 " + r.tail + " 的余额"
                    : result == BankStore.WriteResult.CONFLICT ? "短信余额与现有记录冲突，请手动校准"
                    : "余额记录已是最新";
            } catch (Exception e) {
                note = "短信余额写入失败，原有记录未被覆盖";
            }
        }
        if (wrote && AssetMath.bankKind(r.bank) == 1)
            c.getSharedPreferences("bank_flags", 0).edit().putBoolean("boc_pending", false).apply();
        if (AssetMath.bankKind(r.bank) == 1 && !r.canWriteBalance())
            c.getSharedPreferences("bank_flags", 0).edit().putBoolean("boc_pending", true).apply();

        writeStatus(c, System.currentTimeMillis(), note, wrote, key, 1);
    }

    private static String balanceKey(BankSmsParser.Result sms, long at) {
        return "sms:" + at + ":" + AssetMath.bankAccountKey(sms.bank, sms.tail) + ":" + sms.balance;
    }

    static String scanRecentSms(Context c, CancellationSignal signal) {
        return scanInbox(c, signal, 400);
    }

    static String scanFullInbox(Context c, CancellationSignal signal) {
        return scanInbox(c, signal, 5000);
    }

    private static String scanInbox(Context c, CancellationSignal signal, int limit) {
        if (c.checkSelfPermission(android.Manifest.permission.READ_SMS)
                != PackageManager.PERMISSION_GRANTED) return "请先授予短信权限。";

        InboxScan scan = new InboxScan();
        ContentResolver provider = c.getContentResolver();
        String inbox = scan.read(provider, Telephony.Sms.Inbox.CONTENT_URI, null, null, signal, limit);
        String allIncoming = scan.read(provider, Telephony.Sms.CONTENT_URI, Telephony.Sms.TYPE + "=?",
            new String[]{Integer.toString(Telephony.Sms.MESSAGE_TYPE_INBOX)}, signal, limit);
        StringBuilder result = new StringBuilder("系统收件箱 ").append(inbox)
            .append(" · 短信列表中的收件记录 ").append(allIncoming)
            .append("\n共检查 ").append(scan.seen.size()).append(" 条不同短信");
        if (scan.newestDate > 0) result.append("，最新 ").append(formatDate(scan.newestDate));
        result.append("。");
        if (scan.seen.isEmpty()) return result.append("\n两个入口均未读到可检查的短信。").toString();

        signal.throwIfCanceled();
        int updated = 0, current = 0, conflict = 0, failed = 0;
        boolean bocUpdated = false;
        for (BankStore.Account a : scan.latest.values()) {
            signal.throwIfCanceled();
            try {
                switch (BankStore.putWithResult(c, a)) {
                    case UPDATED:
                        updated++;
                        bocUpdated |= AssetMath.bankKind(a.bank) == 1;
                        break;
                    case ALREADY_CURRENT: current++; break;
                    case CONFLICT: conflict++; break;
                }
            } catch (Exception e) {
                failed++;
            }
        }
        if (updated > 0) {
            String note = "扫描历史短信，已补录 " + updated + " 张卡的余额";
            if (bocUpdated) c.getSharedPreferences("bank_flags", 0).edit().putBoolean("boc_pending", false).apply();
            writeStatus(c, scan.now, note, true, "scan:" + scan.now, updated);
        } else if (scan.newestNoticeAt > Widget.prefs(c).getLong("bankNoticeAt", 0L)) {
            // 识别到了新短信但余额没变化（同一余额的重复通知），也要推进"最近短信"时间，
            // 否则状态一直停在旧时间，看起来像"没自动识别"。
            String note = conflict > 0 ? "已读取到银行短信，同刻记录需校准"
                                                       : failed > 0 ? "已读取到银行短信，余额保存失败"
                : scan.missingBalance > 0 && scan.latest.isEmpty() ? "已读取到银行短信，未识别到余额"
                : scan.missingTail > 0 && scan.latest.isEmpty() ? "已读取到银行短信，未识别到尾号"
                : "已读取到银行短信，余额无变化";
            writeStatus(c, scan.newestNoticeAt, note, false, "seen:" + scan.newestNoticeAt, 0);
        } else if (conflict > 0) {
            Widget.render(c);
        }

        if (scan.latest.isEmpty() && scan.missingTail == 0 && scan.missingBalance == 0)
            return result.append("\n这批短信里没有识别到银行动账通知。").toString();

        if (updated > 0) result.append("\n已更新 ").append(updated).append(" 张卡的余额。");
        if (current > 0) result.append("\n").append(current).append(" 张卡已有同一条或更新的记录。");
        if (conflict > 0) result.append("\n").append(conflict).append(" 张卡有同一时间的冲突记录，请手动校准。");
        if (failed > 0) result.append("\n").append(failed).append(" 张卡的余额保存失败。");
        if (scan.missingTail > 0) result.append("\n").append(scan.missingTail).append(" 条银行短信没有识别到四位尾号。");
        if (scan.missingBalance > 0) result.append("\n").append(scan.missingBalance).append(" 条银行短信没有识别到交易后余额。");
        return result.append(scan.diagnostics).toString();
    }

    private static String formatDate(long date) {
        return date > 0 ? DIAGNOSTIC_TIME.format(Instant.ofEpochMilli(date)) : "时间未知";
    }

    private static final class InboxScan {
        private static final String[] COLUMNS = {
            Telephony.Sms._ID, Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE, Telephony.Sms.DATE_SENT
        };

        final Set<Long> seen = new HashSet<>();
        final Map<String, BankStore.Account> latest = new LinkedHashMap<>();
        final long now = System.currentTimeMillis();
        final StringBuilder diagnostics = new StringBuilder();
        int missingTail, missingBalance, diagnosticCount;
        long newestDate, newestNoticeAt;

        String read(ContentResolver provider, Uri uri, String selection, String[] selectionArgs,
                    CancellationSignal signal, int limit) {
            try (Cursor cursor = provider.query(uri, COLUMNS, selection, selectionArgs,
                    Telephony.Sms.DATE + " DESC", signal)) {
                if (cursor == null) return "不可用";
                int count = cursor.getCount();
                for (int i = 0; i < limit && cursor.moveToNext(); i++) {
                    signal.throwIfCanceled();
                    if (!seen.add(cursor.getLong(0))) continue;
                    long date = cursor.getLong(3);
                    newestDate = Math.max(newestDate, date);
                    long sent = cursor.getLong(4);
                    accept(BankSmsParser.parse(cursor.getString(2), cursor.getString(1)), date,
                        sent > 0 && Math.abs(sent - date) <= 24 * 60 * 60_000L ? sent : date);
                }
                return count + " 条可见" + (count > limit ? "，检查最新 " + limit + " 条" : "");
            } catch (OperationCanceledException e) {
                throw e;
            } catch (SecurityException e) {
                return "系统拒绝访问";
            } catch (RuntimeException e) {
                return "读取失败";
            }
        }

        private void accept(BankSmsParser.Result sms, long date, long transactionAt) {
            if (!sms.hit) return;
            newestNoticeAt = Math.max(newestNoticeAt, date);
            if (sms.tail == null) missingTail++;
            if (sms.balance == null) missingBalance++;
            if (!sms.canWriteBalance()) {
                if (diagnosticCount < 3) {
                    diagnostics.append("\n").append(sms.bank).append(" · ")
                        .append(formatDate(date)).append(" · ").append(sms.note);
                    diagnosticCount++;
                }
                return;
            }
            BankStore.Account next = new BankStore.Account(sms.bank, sms.tail, sms.balance,
                "银行短信", transactionAt, now, balanceKey(sms, transactionAt));
            BankStore.Account previous = latest.get(next.id());
            if (previous == null || transactionAt > previous.effectiveAt) latest.put(next.id(), next);
        }
    }

    private static void writeStatus(Context c, long at, String note, boolean wrote,
                                    String key, int added) {
        SharedPreferences p = Widget.prefs(c);
        p.edit()
            .putLong("bankNoticeAt", at)
            .putString("bankNoticeKey", key)
            .putString("bankNoticeNote", note)
            .putBoolean("bankNoticeWrote", wrote)
            .putInt("bankNoticeCount", p.getInt("bankNoticeCount", 0) + added)
            .putLong("bankUiVersion", at)
            .apply();
        Widget.render(c);
    }
}





