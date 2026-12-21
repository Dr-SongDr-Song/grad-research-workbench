package local.ttfwidget.bank;

import java.time.LocalDateTime;
import java.math.BigDecimal;

public final class BankBalanceParserTest {
    private static final LocalDateTime OBSERVED = LocalDateTime.of(2026,11,16,12,30);
    private static void check(boolean condition, String message) { if (!condition) throw new AssertionError(message); }
    public static void main(String[] args) {
        String refund = "交易成功提醒\n交易时间：11月16日12:25\n交易类型：网上快捷退款（尾号3599）\n交易金额：人民币 12.42\n账户余额：384.64元\n交易说明：点击查看更多详情";
        String payment = "交易时间：11月16日12:26 交易类型：网上快捷支付（尾号3599） 交易金额：人民币 10.00 账户余额：374.64元 交易说明：点击查看更多详情";
        BankBalanceRecord r1 = BankBalanceParser.parseBankOfChina(refund, OBSERVED).orElseThrow();
        BankBalanceRecord r2 = BankBalanceParser.parseBankOfChina(payment, OBSERVED).orElseThrow();
        check(r1.balance.compareTo(new BigDecimal("384.64"))==0, "退款余额解析错误");
        check(r2.balance.compareTo(new BigDecimal("374.64"))==0, "支付余额解析错误");
        check("3599".equals(r2.cardTail), "卡号尾号解析错误");
        BankBalanceLedger ledger = new BankBalanceLedger();
        check(ledger.apply(r1), "首条应接收");
        check(ledger.apply(r2), "新交易应接收");
        check(!ledger.apply(r2), "重复交易应拒绝");
        check(!ledger.apply(r1), "旧交易应拒绝");
        check(ledger.get("中国银行", "3599").balance.compareTo(new BigDecimal("374.64")) == 0, "最终余额错误");
        check(BankBalanceParser.parseBankOfChina("中国银行微银行：交易成功提醒", OBSERVED).isEmpty(), "通知摘要不应当被当作余额");
        String page = "中国银行微银行 交易成功提醒 " + refund + " 交易成功提醒 " + payment;
        check(BankBalanceParser.parseVisiblePage(page, OBSERVED).size() == 2, "整页应识别两个完整卡片");
        check(BankBalanceParser.parseVisiblePage("交易成功提醒 " + payment, OBSERVED).isEmpty(), "缺少银行身份的页面不应读取");
        BankBalanceRecord sameMinute = new BankBalanceRecord("中国银行", "3599", r2.transactionTime,
            "另笔交易", new BigDecimal("1.00"), new BigDecimal("375.64"));
        check(!ledger.apply(sameMinute), "同一分钟不同交易不得武断覆盖");

        // ===== R7 / B10：聚合提示与脏值降级 =====
        check(BankBalanceParser.aggregationNote(refund, OBSERVED).isEmpty(), "R7 单卡不提示聚合");
        check("多笔聚合请核对".equals(BankBalanceParser.aggregationNote(page, OBSERVED)),
            "R7 多卡聚合提示核对");
        String aggregated = "交易时间：11月16日12:26 交易类型：转账 尾号3599 交易金额：10.00 "
            + "账户余额：5,000.00元 账户余额：4,900.00元";
        BankBalanceRecord last = BankBalanceParser.parseBankOfChina(aggregated, OBSERVED).orElseThrow();
        check(last.balance.compareTo(new BigDecimal("4900.00")) == 0, "R7 同段多余额取最后一笔");
        check(BankBalanceParser.parseBankOfChina("", OBSERVED).isEmpty(), "B10 空串安全返回");
        check(BankBalanceParser.parseBankOfChina(null, OBSERVED).isEmpty(), "B10 null 安全返回");
        check(BankBalanceParser.parseBankOfChina(refund, null).isEmpty(), "B10 观察时间为 null 安全返回");
        check(BankBalanceParser.parseBankOfChina(refund.replace("384.64", "-384.64"), OBSERVED).isEmpty(),
            "B10 负余额不写入");
        check(BankBalanceParser.parseBankOfChina(refund.replace("12.42", "12.424"), OBSERVED).isEmpty(),
            "B10 三位小数金额不截取");
        check(BankBalanceParser.parseBankOfChina(refund.replace("11月16日", "12月16日"), OBSERVED).isEmpty(),
            "B10 未来时间不覆盖当前余额");
        check(BankBalanceParser.parseBankOfChina(refund.replace("11月16日", "1月1日"),
            LocalDateTime.of(2027, 1, 2, 12, 30)).isPresent(), "B10 跨年日期推断最近年份");
        System.out.println("PASS: 2 条交易卡片、去重、乱序、无余额通知、跨卡防混淆、同分钟歧义与聚合核对共通过 22 项断言");
    }
}
