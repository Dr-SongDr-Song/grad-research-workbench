package local.ttfwidget.bank;

import java.util.Locale;

/** 通知解析纯 JDK 回归测试：重点是「不猜余额」与聚合多笔取最新。 */
public final class BankNoticeParserTest {
    private static int passed = 0;

    private static void check(boolean condition, String name) {
        if (!condition) throw new AssertionError("FAIL: " + name);
        passed++;
    }

    public static void main(String[] args) {
        BankNoticeParser.Result full = BankNoticeParser.parse(
            "中国银行微银行 交易成功提醒 尾号1234 交易金额: 人民币100.00 账户余额: 人民币5,000.00元");
        check(full.hit, "标准动账通知命中");
        check("1234".equals(full.tail), "提取卡尾号");
        check("5000.00".equals(full.balance), "提取交易后余额");
        check("100.00".equals(full.amount), "提取交易金额");
        check(full.canWriteBalance(), "允许写入余额");

        BankNoticeParser.Result summary = BankNoticeParser.parse("中国银行微银行：交易成功提醒");
        check(summary.hit, "纯摘要通知也命中");
        check(!summary.canWriteBalance(), "摘要通知不写余额");
        check(summary.balance == null, "摘要通知没有余额字段");

        BankNoticeParser.Result pay = BankNoticeParser.parse("微信支付 -18.50 已支付");
        check(!pay.hit, "微信支付凭证不误判");

        BankNoticeParser.Result multi = BankNoticeParser.parse(
            "中国银行微银行 交易成功提醒 尾号1234 账户余额: 5,000.00元 "
          + "交易成功提醒 尾号1234 账户余额: 4,900.00元");
        check("4900.00".equals(multi.balance), "聚合多笔取最后一笔余额");
        check(multi.note.contains("多笔聚合请核对"), "R7 多笔聚合提示核对");
        check(!full.note.contains("多笔聚合请核对"), "R7 单笔通知不误报聚合");

        BankNoticeParser.Result noTail = BankNoticeParser.parse("中国银行 账户余额：1,234.56元");
        check(noTail.hit && !noTail.canWriteBalance(), "有余额但无尾号不写入");

        BankNoticeParser.Result spaced = BankNoticeParser.parse(
            "中国银行微银行\n交易成功提醒 尾号　1234\n账户余额：人民币 3,210.00 元");
        check(spaced.canWriteBalance(), "全角空格与换行归一化后可解析");
        check("3210.00".equals(spaced.balance), "归一化后余额正确");

        BankNoticeParser.Result amountOnly = BankNoticeParser.parse(
            "中国银行微银行 交易成功提醒 尾号1234 支出人民币100.00元");
        check(amountOnly.hit && !amountOnly.canWriteBalance(), "只有交易金额绝不反推余额");
        check("100.00".equals(amountOnly.amount), "交易金额仍被记录用于诊断");

        BankNoticeParser.Result bad = BankNoticeParser.parse("中国银行微银行 余额不足，请充值");
        check(bad.hit && bad.balance == null, "余额不足提示不产生金额");

        BankNoticeParser.Result nil = BankNoticeParser.parse(null);
        check(!nil.hit, "空文本安全返回");
        check(!BankNoticeParser.parse("").hit, "B10 空串安全返回");
        check(BankNoticeParser.parse("中国银行微银行 尾号1234 账户余额: -100.00元").balance == null,
            "B10 负余额不写入");
        check(BankNoticeParser.parse("中国银行微银行 尾号1234 账户余额: 1234567890123.00元").balance == null,
            "B10 超长金额不写入");
        check(BankNoticeParser.parse("中国银行微银行 尾号1234 账户余额: 100.000元").balance == null,
            "B10 三位小数不截取");

        System.out.println(String.format(Locale.CHINA, "PASS: 通知解析 %d 项断言通过", passed));
    }
}
