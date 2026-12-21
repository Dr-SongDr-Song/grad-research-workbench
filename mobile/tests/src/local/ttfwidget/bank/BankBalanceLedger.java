package local.ttfwidget.bank;

import java.util.HashMap;
import java.util.Map;

/** 内存中的最新余额状态；持久化层应使用 Android Keystore 加密，见 README。 */
public final class BankBalanceLedger {
    private final Map<String, BankBalanceRecord> latest = new HashMap<>();

    /** 同一分钟存在不同事件时无法靠分钟级时间戳确定最终余额，拒绝覆盖。 */
    public synchronized boolean apply(BankBalanceRecord candidate) {
        BankBalanceRecord current = latest.get(candidate.accountKey());
        if (current != null) {
            if (candidate.eventKey().equals(current.eventKey())) return false;
            if (!candidate.transactionTime.isAfter(current.transactionTime)) return false;
        }
        latest.put(candidate.accountKey(), candidate);
        return true;
    }

    public synchronized BankBalanceRecord get(String bankName, String cardTail) {
        return latest.get(bankName + "#" + cardTail);
    }
}
