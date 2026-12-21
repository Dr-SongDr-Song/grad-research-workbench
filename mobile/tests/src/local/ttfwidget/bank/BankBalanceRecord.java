package local.ttfwidget.bank;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Objects;

/** 从用户可见的银行动账卡片提取的余额快照；不是银行开放 API。 */
public final class BankBalanceRecord {
    public final String bankName;
    public final String cardTail;
    public final LocalDateTime transactionTime;
    public final String transactionType;
    public final BigDecimal transactionAmount;
    public final BigDecimal balance;

    public BankBalanceRecord(String bankName, String cardTail,
                             LocalDateTime transactionTime, String transactionType,
                             BigDecimal transactionAmount, BigDecimal balance) {
        this.bankName = Objects.requireNonNull(bankName);
        this.cardTail = Objects.requireNonNull(cardTail);
        this.transactionTime = Objects.requireNonNull(transactionTime);
        this.transactionType = Objects.requireNonNull(transactionType);
        this.transactionAmount = Objects.requireNonNull(transactionAmount);
        this.balance = Objects.requireNonNull(balance);
    }

    public String accountKey() { return bankName + "#" + cardTail; }

    /** 去重键：不能只用通知时间，同一分钟可能有多笔交易。 */
    public String eventKey() {
        return accountKey() + "|" + transactionTime + "|" + transactionType +
                "|" + transactionAmount.toPlainString() + "|" + balance.toPlainString();
    }

    @Override public String toString() {
        return accountKey() + " " + transactionTime + " 余额=" + balance;
    }
}
