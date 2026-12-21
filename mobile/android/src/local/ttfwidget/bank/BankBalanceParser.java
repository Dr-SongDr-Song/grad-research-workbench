package local.ttfwidget.bank;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Optional;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 中国银行微银行卡片文本解析器（原型）。只处理用户可见的四项字段，
 * 不登录微信、不访问微信私有数据库、不绕过系统保护。
 */
public final class BankBalanceParser {
    private static final Pattern DATE = Pattern.compile(
            "交易时间\\s*[:：]\\s*(?:(\\d{4})年)?\\s*(\\d{1,2})月\\s*(\\d{1,2})日\\s*(\\d{1,2})[:：](\\d{2})");
    private static final Pattern TYPE = Pattern.compile(
            "交易类型\\s*[:：]\\s*(.*?)(?=交易金额\\s*[:：]|账户余额\\s*[:：]|交易说明\\s*[:：]|$)", Pattern.DOTALL);
    private static final Pattern AMOUNT = Pattern.compile(
            "交易金额\\s*[:：]\\s*(?:人民币|CNY|[¥￥])?\\s*([0-9][0-9,]*\\.[0-9]{2})(?=\\s|元|账户余额|交易说明|$)");
    private static final Pattern BALANCE = Pattern.compile(
            "账户余额\\s*[:：]\\s*(?:人民币|CNY|[¥￥])?\\s*([0-9][0-9,]*\\.[0-9]{2})\\s*元?");
    private static final Pattern TAIL = Pattern.compile("尾号\\s*([0-9]{4})");

    private BankBalanceParser() {}

    public static Optional<BankBalanceRecord> parseBankOfChina(String raw, LocalDateTime observedAt) {
        if (raw == null || observedAt == null) return Optional.empty();
        // 保留字段顺序，规范化全角空格与换行；切忌把多张卡的卡片混成一个字符串。
        String text = raw.replace('\u3000', ' ').replaceAll("[\\r\\n\\t]+", " ").replaceAll(" {2,}", " ").trim();
        Matcher d = DATE.matcher(text), t = TYPE.matcher(text), a = AMOUNT.matcher(text), b = BALANCE.matcher(text), c = TAIL.matcher(text);
        if (!(d.find() && t.find() && c.find())) return Optional.empty();
        try {
            int year = d.group(1) == null ? inferYear(observedAt.toLocalDate(), Integer.parseInt(d.group(2)), Integer.parseInt(d.group(3))) : Integer.parseInt(d.group(1));
            LocalDateTime time = LocalDateTime.of(
                    LocalDate.of(year, Integer.parseInt(d.group(2)), Integer.parseInt(d.group(3))),
                    LocalTime.of(Integer.parseInt(d.group(4)), Integer.parseInt(d.group(5))));
            // 最多容忍银行短信与手机时钟存在一天的偏差；禁止未来很久的数据覆盖当前余额。
            if (time.isAfter(observedAt.plusDays(1))) return Optional.empty();
            // R7：同一段里出现多笔时取最后一条金额/余额，避免误用第一笔余额。
            BigDecimal amount = lastMoney(a);
            BigDecimal balance = lastMoney(b);
            if (amount == null || balance == null) return Optional.empty();
            String type = t.group(1).trim();
            if (type.isEmpty()) return Optional.empty();
            return Optional.of(new BankBalanceRecord("中国银行", c.group(1), time, type, amount, balance));
        } catch (RuntimeException e) {
            return Optional.empty();
        }
    }

    /** 可见微信会话内容：严格以每张“交易成功提醒”卡片为界解析，避免跨卡拼字段。 */
    public static List<BankBalanceRecord> parseVisiblePage(String page, LocalDateTime now) {
        List<BankBalanceRecord> found = new ArrayList<>();
        if (page == null || !page.contains("中国银行微银行")) return found;
        String[] sections = page.split("交易成功提醒", -1);
        for (int i = 1; i < sections.length; i++) {
            Optional<BankBalanceRecord> record = parseBankOfChina(sections[i], now);
            if (record.isPresent()) found.add(record.get());
        }
        return found;
    }

    /**
     * R7：整页/聚合通知的核对提示。parseVisiblePage 会逐卡解析，但调用方展示
     * 最终余额时应同时展示本提示，避免把多笔聚合的最后一笔当成唯一交易。
     */
    public static String aggregationNote(String page, LocalDateTime now) {
        if (page == null) return "";
        int balances = count(page, "账户余额") + count(page, "可用余额")
                + count(page, "交易后余额") + count(page, "活期余额");
        if (balances == 0) balances = count(page, "余额");
        int amounts = count(page, "交易金额");
        if (parseVisiblePage(page, now).size() > 1 || balances > 1 || amounts > 1)
            return "多笔聚合请核对";
        return "";
    }

    private static int count(String text, String token) {
        int n = 0, from = 0;
        while ((from = text.indexOf(token, from)) >= 0) { n++; from += token.length(); }
        return n;
    }

    private static BigDecimal lastMoney(Matcher m) {
        BigDecimal last = null;
        while (m.find()) {
            try {
                BigDecimal v = new BigDecimal(m.group(1).replace(",", ""));
                if (v.signum() >= 0 && v.scale() == 2
                        && v.compareTo(new BigDecimal("1000000000000")) < 0) last = v;
            } catch (RuntimeException ignored) { }
        }
        return last;
    }

    private static int inferYear(LocalDate now, int month, int day) {
        // 交易提醒跨年时选与观察日期最近的合理年份。
        int bestYear = now.getYear();
        long bestDistance = Long.MAX_VALUE;
        for (int y=now.getYear()-1; y<=now.getYear()+1; y++) {
            try {
                long distance = Math.abs(java.time.temporal.ChronoUnit.DAYS.between(LocalDate.of(y, month, day), now));
                if (distance < bestDistance) { bestYear=y; bestDistance=distance; }
            } catch (RuntimeException ignored) { }
        }
        return bestYear;
    }
}
