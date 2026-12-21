package local.ttfwidget.bank;

import java.util.Locale;

/** 银行短信解析纯 JDK 回归测试：多家银行格式、缺字段不写、非短信不误判。 */
public final class BankSmsParserTest {
    private static int passed = 0;

    private static void check(boolean condition, String name) {
        if (!condition) throw new AssertionError("FAIL: " + name);
        passed++;
    }

    public static void main(String[] args) {
        BankSmsParser.Result boc = BankSmsParser.parse(
            "【中国银行】您尾号1234的账户于11月16日14:05支出人民币100.00元，交易后余额5,000.00元", "95566");
        check(boc.canWriteBalance(), "中国银行标准动账短信可写入");
        check("中国银行".equals(boc.bank), "识别中国银行");
        check("1234".equals(boc.tail), "提取尾号");
        check("5000.00".equals(boc.balance), "提取交易后余额");
        check("100.00".equals(boc.amount), "提取交易金额");
        check("支出".equals(boc.direction), "识别支出方向");

        BankSmsParser.Result ccb = BankSmsParser.parse(
            "【中国建设银行】您尾号5678的储蓄卡11月16日消费人民币88.50元，余额3,210.00元", "95533");
        check(ccb.canWriteBalance(), "建行短信可写入");
        check("中国建设银行".equals(ccb.bank), "识别中国建设银行");
        check("3210.00".equals(ccb.balance), "建行余额正确");

        BankSmsParser.Result unionPay = BankSmsParser.parse(
            "您的借记卡/账户1234于11月16日银联入账人民币2.00元（测试姓名）,交易后余额370.00【中国银行】", null);
        check(unionPay.canWriteBalance(), "中行银联入账，银行名在末尾，余额无元字");
        check("中国银行".equals(unionPay.bank) && "1234".equals(unionPay.tail),
            "中行借记卡/账户格式提取银行和尾号");
        check("370.00".equals(unionPay.balance), "取中行交易后余额");

        BankSmsParser.Result transfer = BankSmsParser.parse(
            "【建设银行】您账户5678于11月16日15:39向测试姓名转账支取支出2元,可用余额1271.00元。查明细example.invalid/a", null);
        check(transfer.canWriteBalance(), "建行转账支取，交易金额为整数");
        check("建设银行".equals(transfer.bank) && "5678".equals(transfer.tail),
            "建行简称和账户尾号");
        check("1271.00".equals(transfer.balance), "取建行可用余额");

        String bocText = "借记卡/账户2345银联入账人民币1.00元,交易后余额300.00【中国银行】";
        String ccbText = "【建设银行】您账户6789转账支取支出1元,可用余额400.00元。";
        check("300.00".equals(BankSmsParser.parsePasted(bocText).balance), "粘贴中行余额");
        check("400.00".equals(BankSmsParser.parsePasted(ccbText).balance), "粘贴建行余额");
        check(!BankSmsParser.parsePasted(bocText + ccbText).canWriteBalance(), "拒绝粘贴两条短信");
        check(!BankSmsParser.parsePasted("").canWriteBalance(), "空粘贴无法写入余额");
        check(!BankSmsParser.parsePasted("【建设银行】您账户6789支取1元。").canWriteBalance(),
            "粘贴无余额短信时不猜金额");

        BankSmsParser.Result cmb = BankSmsParser.parse(
            "【招商银行】您尾号9012的卡11月16日收入人民币2,000.00元，余额7,000.00元", "95555");
        check("收入".equals(cmb.direction), "识别收入方向");
        check("7000.00".equals(cmb.balance), "招行余额正确");

        BankSmsParser.Result noBalance = BankSmsParser.parse(
            "【中国银行】您尾号1234账户于11月16日支出人民币100.00元", null);
        check(noBalance.hit && !noBalance.canWriteBalance(), "无余额短信不写入");
        check(noBalance.balance == null, "无余额时不猜金额");

        BankSmsParser.Result noTail = BankSmsParser.parse("【中国银行】您账户余额5,000.00元", null);
        check(noTail.hit && !noTail.canWriteBalance(), "有余额但缺尾号不写入");

        BankSmsParser.Result smsCode = BankSmsParser.parse("验证码 123456，请勿泄露", null);
        check(!smsCode.hit, "普通验证码短信不误判");

        BankSmsParser.Result bySender = BankSmsParser.parse(
            "您尾号1234账户支出人民币100.00元，余额5,000.00元", "1069095566");
        check(bySender.canWriteBalance(), "正文无银行名时按发件短号识别");
        check("中国银行".equals(bySender.bank), "短号映射到中国银行");

        BankSmsParser.Result spaced = BankSmsParser.parse(
            "【中国银行】\n您尾号　1234账户支出人民币100.00元\n余额：人民币 3,210.00 元", null);
        check(spaced.canWriteBalance(), "换行与全角空格归一化后可解析");
        check("3210.00".equals(spaced.balance), "归一化后余额正确");

        BankSmsParser.Result integerBalance = BankSmsParser.parse(
            "【中国银行】尾号1234 余额5000元", null);
        check(integerBalance.hit && "5000".equals(integerBalance.balance), "整数余额格式可写入");

        BankSmsParser.Result oneDecimal = BankSmsParser.parse(
            "【中国银行】尾号1234 余额5000.5元", null);
        check(oneDecimal.hit && "5000.5".equals(oneDecimal.balance), "一位小数余额可写入");

        BankSmsParser.Result maskedTail = BankSmsParser.parse(
            "【工商银行】您尾号****1234的账户余额2,000.00元", null);
        check("1234".equals(maskedTail.tail) && "2000.00".equals(maskedTail.balance),
            "掩码尾号可识别");

        BankSmsParser.Result shortBank = BankSmsParser.parse(
            "中行尾号1234账户余额3,000.00元", null);
        check("中行".equals(shortBank.bank) && "3000.00".equals(shortBank.balance),
            "银行简称可识别");

        BankSmsParser.Result titled = BankSmsParser.parse(
            "【某某城市商业银行】您尾号4321账户余额6,000.00元", null);
        check(titled.canWriteBalance() && "某某城市商业银行".equals(titled.bank)
            && "6000.00".equals(titled.balance), "方括号标题内任意银行名可识别");

        BankSmsParser.Result fullWidth = BankSmsParser.parse(
            "【建设银行】您账户１２３４转账支出2元，可用余\u200B额： ＲＭＢ\u00A0１，２７１．７４元。", null);
        check(fullWidth.canWriteBalance() && "1234".equals(fullWidth.tail)
            && "1271.74".equals(fullWidth.balance), "全角数字、货币缩写与不可见间隔可识别");
        BankSmsParser.Result currencyInBrackets = BankSmsParser.parse(
            "借记卡/账户5678银联入账2元,交易后余额为：(人民币)370.8【中国银行】", null);
        check("370.8".equals(currencyInBrackets.balance), "兼容币种括号和一位小数");
        BankSmsParser.Result threeDecimals = BankSmsParser.parse(
            "【建设银行】您账户1234支出10元，可用余额370.879元。", null);
        check(threeDecimals.hit && threeDecimals.balance == null && threeDecimals.note.contains("金额未识别"),
            "禁止截取三位小数作为余额");
        check(BankSmsParser.parse("【建设银行】您账户1234支出10元，可用余额30%。", null).balance == null,
            "百分比不是余额");
        check(BankSmsParser.parse("【建设银行】您账户1234支出10元，可用余额3,24.00元。", null).balance == null,
            "拒绝分组不规范的金额");
        check(noBalance.note.contains("未见余额字段"), "缺少余额字段的明细");
        check("300.00".equals(BankSmsParser.parse("【中国银行】账户1234入账1元，余额300.00，交易完成。", null).balance),
            "余额金额后允许中文逗号");

        BankSmsParser.Result integerOut = BankSmsParser.parse(
            "【建设银行】您账户1234转账支取支出2元,可用余额人民币1,271.74元。", null);
        check("2".equals(integerOut.amount) && "支出".equals(integerOut.direction), "流水取整数支出而非余额");
        BankSmsParser.Result onlyBalance = BankSmsParser.parse("【中国银行】账户1234可用余额人民币1000.00元", null);
        check(onlyBalance.amount == null && onlyBalance.direction.isEmpty(), "余额通知不会产生收支流水");
        check(BankSmsParser.parse("【中国银行】账户1234向天天基金申购支付人民币10.00元，余额100.00元", null).explicitFund,
            "银行短信可明确标记为基金申购");
        check(BankSmsParser.parse("【中国银行】账户1234支付失败人民币10.00元，余额100.00元", null).amount == null,
            "失败扣款不计入");

        BankSmsParser.Result nil = BankSmsParser.parse(null, null);
        check(!nil.hit, "空短信安全返回");
        check(!BankSmsParser.parse("", null).hit, "B10 空串安全返回");
        check(BankSmsParser.parse("【中国银行】尾号1234账户余额-100.00元", null).balance == null,
            "B10 负余额不写入");
        check(BankSmsParser.parse("【中国银行】尾号1234账户余额1234567890123.00元", null).balance == null,
            "B10 超出上限的余额不写入");
        check(BankSmsParser.parse("【中国银行】尾号1234支出人民币100.000元，余额500.00元", null).amount == null,
            "B10 三位小数交易金额不截取");

        System.out.println(String.format(Locale.CHINA, "PASS: 银行短信解析 %d 项断言通过", passed));
    }
}





