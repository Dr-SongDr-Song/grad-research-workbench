package local.ttfwidget.bank;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 银行动账短信解析（纯 Java，不依赖 Android）。
 *
 * 只提取银行名、卡尾号、交易后余额、交易金额与收支方向，不保存短信原文。
 * 必须同时拿到「银行名 + 尾号 + 交易后余额」才允许写入余额，绝不反推金额。
 */
public final class BankSmsParser {
    public static final class Result {
        public final boolean hit;
        public final String bank;
        public final String tail;
        public final String balance;
        public final String amount;
        public final String direction;
        public final String note;
        public final boolean explicitFund;

        Result(boolean hit, String bank, String tail, String balance, String amount,
               String direction, String note) {
            this(hit, bank, tail, balance, amount, direction, note, false);
        }

        Result(boolean hit, String bank, String tail, String balance, String amount,
               String direction, String note, boolean explicitFund) {
            this.hit = hit; this.bank = bank; this.tail = tail; this.balance = balance;
            this.amount = amount; this.direction = direction; this.note = note;
            this.explicitFund = explicitFund;
        }

        public boolean canWriteBalance() { return hit && bank != null && tail != null && balance != null; }
    }

    private static final String[] BANKS = {
        "中国银行", "中国建设银行", "建设银行", "中国工商银行", "工商银行",
        "中国农业银行", "农业银行", "招商银行", "交通银行", "中国邮政储蓄银行",
        "邮储银行", "中信银行", "光大银行", "中国民生银行", "民生银行",
        "浦发银行", "兴业银行", "平安银行", "华夏银行", "广发银行",
        "北京银行", "上海银行", "江苏银行", "宁波银行", "农商银行", "农村商业银行",
        // 常见简称：正文只写简称且发件号不匹配白名单时仍能识别。
        "中行", "建行", "工行", "农行", "招行", "交行"
    };
    private static final String[] SENDERS = {
        "95566", "95533", "95588", "95599", "95555", "95559", "95580",
        "95558", "95595", "95568", "95511", "95577", "95501", "95508", "95528"
    };
    private static final String[] SENDER_BANKS = {
        "中国银行", "中国建设银行", "中国工商银行", "中国农业银行", "招商银行", "交通银行",
        "中国邮政储蓄银行", "中信银行", "光大银行", "中国民生银行", "平安银行", "浦发银行",
        "兴业银行", "华夏银行", "广发银行"
    };

    private static final Pattern TAIL = Pattern.compile(
        "(?:尾号|卡号|账号|账户)(?:后四位)?\\s*(?:为|是|[:：])?\\s*[*×·]{0,6}\\s*([0-9]{4})(?![0-9])");
    private static final Pattern BALANCE = Pattern.compile(
        "(?:当前余额|账户余额|交易后余额|可用余额|活期余额|余额)"
        + "\\s*(?:为|是)?\\s*[:=]?\\s*(?:\\((?:人民币|(?i:CNY|RMB))\\)|人民币|(?i:CNY|RMB)|¥)?\\s*"
        + "((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\\.[0-9]{1,2})?)"
        + "(?![0-9]|[.,][0-9]|\\s*%)\\s*元?");
    private static final String MONEY = "((?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\\.[0-9]{1,2})?)(?![0-9]|[.,][0-9]|\\s*%)";
    private static final String CNY = "(?:人民币|(?i:CNY|RMB)|¥)";
    private static final Pattern AMOUNT_CNY = Pattern.compile(CNY + "\\s*" + MONEY);
    private static final Pattern AMOUNT_WORD = Pattern.compile(
        "(?:支出|支取|消费|收入|存入|转入|转出|汇入|汇出|取出|扣款|支付|缴费|退款|工资|到账|入账|收款|金额)"
        + "\\s*(?:为|是|[:：])?\\s*(?:" + CNY + "\\s*" + MONEY + "|" + MONEY + "\\s*元)");
    private static final Pattern FUND_TRADE = Pattern.compile(
        "(?:天天基金|东方财富基金|活期宝).{0,24}(?:申购|赎回|定投|买入|卖出|充值|取现|提现)"
        + "|(?:申购|赎回|定投|买入|卖出|充值|取现|提现).{0,24}(?:天天基金|东方财富基金|活期宝)");
    private static final String[] IN_WORDS = {
        "收入", "存入", "转入", "汇入", "到账", "工资", "退款", "利息", "入账", "收款", "贷记"
    };
    private static final String[] OUT_WORDS = {
        "支出", "消费", "取出", "支取", "转出", "汇出", "汇款", "扣款", "支付", "缴费", "取款", "借记", "扣费", "转支"
    };

    private BankSmsParser() {}

    public static Result parse(String body, String address) {
        if (body == null) return new Result(false, null, null, null, null, "", "无短信正文");
        String text = normalize(body);
        String bank = detectBank(text, address);
        boolean transaction = hasTransactionWord(text) || text.contains("余额");
        if (bank == null || !transaction)
            return new Result(false, null, null, null, null, "", "非银行动账短信");

        Matcher tailM = TAIL.matcher(text);
        String tail = tailM.find() ? tailM.group(1) : null;
        String balance = lastValid(BALANCE.matcher(text));
        Matcher balanceField = BALANCE.matcher(text);
        String transactionText = balanceField.find() ? text.substring(0, balanceField.start()) : text;
        String direction = direction(transactionText.replace("借记卡", "银行卡"));
        // A currency marker in a balance clause must never become a transaction amount.
        String amount = lastValid(AMOUNT_WORD.matcher(transactionText));
        if (amount == null) amount = lastValid(AMOUNT_CNY.matcher(transactionText));
        if (text.matches(".*(?:交易失败|支付失败|扣款失败|交易未成功|余额不足|动账提醒失败).*"))
            amount = null;
        boolean explicitFund = FUND_TRADE.matcher(transactionText).find();

        String note;
        if (balance == null) {
            note = text.contains("余额") ? "正文有“余额”字样，金额未识别" : "正文未见余额字段";
            if (tail == null) note += "，四位尾号也未识别";
        } else if (tail == null) {
            note = "已识别余额，四位尾号未识别";
        } else {
            note = "已从短信读取 " + bank + " 尾号 " + tail + " 的余额";
        }
        return new Result(true, bank, tail, balance, amount, direction, note, explicitFund);
    }

    /** 粘贴时只接收一条余额通知，避免把一张卡的尾号与另一张卡的余额合在一起。 */
    public static Result parsePasted(String body) {
        if (body == null || body.trim().isEmpty())
            return new Result(false, null, null, null, null, "", "请粘贴一条银行动账短信");
        String text = normalize(body);
        Matcher balances = BALANCE.matcher(text);
        Matcher tails = TAIL.matcher(text);
        if ((balances.find() && balances.find()) || (tails.find() && tails.find()))
            return new Result(false, null, null, null, null, "", "请一次只粘贴一条卡片余额明确的短信");
        return parse(text, null);
    }

    static String normalize(String raw) {
        return Normalizer.normalize(raw, Normalizer.Form.NFKC)
            .replaceAll("[\u200B\u200E\u200F\u2060\uFEFF]", "")
            .replaceAll("[\\p{Z}\\s]+", " ").trim();
    }

    /** 从【某某银行】或 「某某银行」标题里提取银行名，兜底识别白名单之外的银行。 */
    private static final Pattern BANK_TITLE = Pattern.compile(
        "[【\\[]([\\p{IsHan}]{2,10}银行)[】\\]]");

    private static String detectBank(String text, String address) {
        for (String b : BANKS) if (text.contains(b)) return b;
        Matcher title = BANK_TITLE.matcher(text);
        if (title.find()) return title.group(1);
        if (address != null) {
            String a = address.replaceAll("[^0-9]", "");
            for (int i = 0; i < SENDERS.length; i++)
                if (a.endsWith(SENDERS[i]) || a.contains(SENDERS[i])) return SENDER_BANKS[i];
        }
        return null;
    }

    private static boolean hasTransactionWord(String text) {
        for (String w : IN_WORDS) if (text.contains(w)) return true;
        for (String w : OUT_WORDS) if (text.contains(w)) return true;
        return false;
    }

    private static String direction(String text) {
        int in = -1, out = -1;
        for (String w : IN_WORDS) in = Math.max(in, text.lastIndexOf(w));
        for (String w : OUT_WORDS) out = Math.max(out, text.lastIndexOf(w));
        if (in < 0 && out < 0) return "";
        return in >= out ? "收入" : "支出";
    }

    private static String lastValid(Matcher m) {
        String found = null;
        while (m.find()) {
            String matched = m.group(1);
            if (matched == null) matched = m.group(2);
            String digits = matched.replace(",", "");
            try {
                BigDecimal v = new BigDecimal(digits);
                if (v.signum() >= 0 && v.scale() <= 2
                    && v.compareTo(new BigDecimal("1000000000000")) < 0) found = v.toPlainString();
            } catch (RuntimeException ignored) { }
        }
        return found;
    }
}



