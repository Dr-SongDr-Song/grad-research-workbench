package local.ttfwidget.bank;

import java.math.BigDecimal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 微信银行动账通知的结构化解析（纯 Java，不依赖 Android）。
 *
 * 只提取卡尾号、交易后余额、交易金额这三项脱敏字段，不保存通知原文。
 * 解析不到「尾号 + 余额」时一律返回不可写，绝不用交易金额反推余额。
 */
public final class BankNoticeParser {
    public static final class Result {
        public final boolean hit;
        public final String tail;
        public final String balance;
        public final String amount;
        public final String note;

        Result(boolean hit, String tail, String balance, String amount, String note) {
            this.hit = hit; this.tail = tail; this.balance = balance;
            this.amount = amount; this.note = note;
        }

        /** 只有同时拿到尾号与交易后余额，才允许写入本机余额记录。 */
        public boolean canWriteBalance() { return hit && tail != null && balance != null; }
    }

    private static final Pattern TAIL = Pattern.compile(
            "(?:尾号|卡号|账户)\\s*[:：]?\\s*([0-9]{4})(?![0-9])");
    private static final Pattern BALANCE = Pattern.compile(
            "(?:账户余额|可用余额|活期余额|余额)\\s*[:：]?\\s*(?:人民币|CNY|[¥￥])?\\s*([0-9][0-9,]*\\.[0-9]{2})(?![0-9])\\s*元?");
    private static final Pattern AMOUNT = Pattern.compile(
            "(?:交易金额|金额|支出|消费|收入|转入|转出|转账|存入|取出|存入金额)\\s*[:：]?\\s*(?:人民币|CNY|[¥￥])?\\s*([0-9][0-9,]*\\.[0-9]{2})(?![0-9])");

    private BankNoticeParser() {}

    public static Result parse(String raw) {
        if (raw == null) return new Result(false, null, null, null, "无通知文本");
        String text = normalize(raw);
        boolean identity = text.contains("微银行") || text.contains("中国银行")
                || text.contains("中行") || text.contains("BOC") || text.contains("boc");
        Matcher tailM = TAIL.matcher(text);
        boolean hasTail = tailM.find();
        boolean transaction = text.contains("交易") || text.contains("动账")
                || text.contains("余额") || text.contains("支出") || text.contains("收入")
                || text.contains("转账") || text.contains("消费") || text.contains("入账")
                || text.contains("出账") || text.contains("提醒");
        // 不写银行名、但同时给出尾号与余额的动账通知也认；微信支付凭证没有余额字段，不会被误判。
        boolean hit = (identity && transaction) || (hasTail && text.contains("余额") && transaction);
        if (!hit) return new Result(false, null, null, null, "非银行动账通知");

        String tail = hasTail ? tailM.group(1) : null;
        // 微信「服务通知」可能聚合多笔动账；取最后一条余额，通常是最新的交易后余额。
        String balance = lastValid(BALANCE.matcher(text));
        String amount = lastValid(AMOUNT.matcher(text));
        boolean aggregated = countValid(BALANCE.matcher(text)) > 1 || countValid(AMOUNT.matcher(text)) > 1;
        String note;
        if (tail == null && balance == null) note = "已捕获动账通知，未含余额与尾号，请打开微信交易卡片";
        else if (tail == null) note = "已捕获动账通知，含余额但缺卡尾号，未写入";
        else if (balance == null) note = "已捕获动账通知，未含交易后余额，请打开微信交易卡片";
        else note = "已从通知更新尾号 " + tail + " 的余额";
        // R7：多笔聚合时最后一条余额未必是用户想核对的那一笔，明确提示复核。
        if (aggregated) note += " · 多笔聚合请核对";
        return new Result(true, tail, balance, amount, note);
    }

    /** 全角空格 / 换行归一，避免文本被拆行后正则失效。 */
    static String normalize(String raw) {
        return raw.replace('\u3000', ' ').replaceAll("[\\r\\n\\t]+", " ")
                  .replaceAll(" {2,}", " ").trim();
    }

    private static String lastValid(Matcher m) {
        String found = null;
        while (m.find()) {
            try {
                BigDecimal v = new BigDecimal(m.group(1).replace(",", ""));
                if (valid(v)) found = v.toPlainString();
            } catch (RuntimeException ignored) { }
        }
        return found;
    }

    private static int countValid(Matcher m) {
        int count = 0;
        while (m.find()) {
            try {
                if (valid(new BigDecimal(m.group(1).replace(",", "")))) count++;
            } catch (RuntimeException ignored) { }
        }
        return count;
    }

    private static boolean valid(BigDecimal v) {
        return v.signum() >= 0 && v.scale() <= 2
                && v.compareTo(new BigDecimal("1000000000000")) < 0;
    }
}
