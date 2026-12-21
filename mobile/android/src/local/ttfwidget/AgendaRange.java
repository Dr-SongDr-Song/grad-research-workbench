package local.ttfwidget;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** Date-only window shared by the settings draft and widget filtering. */
final class AgendaRange {
    static final int[] DAYS = {0, 1, 7, 30, 365, -1};
    static final String[] LABELS = {"自动选择", "今天", "未来 7 天", "未来 30 天", "未来一年", "自定义日期"};
    final LocalDate first, last;

    AgendaRange(LocalDate first, LocalDate last) {
        this.first = first;
        this.last = last.isBefore(first) ? first : last;
    }

    static int validDays(int value) {
        for (int days : DAYS) if (days == value) return value;
        return 0;
    }

    static AgendaRange of(LocalDate today, int days, String from, String to) {
        days = validDays(days);
        if (days > 0) return new AgendaRange(today, today.plusDays(days - 1));
        if (days == -1) {
            try { return new AgendaRange(LocalDate.parse(from), LocalDate.parse(to)); }
            catch (Exception ignored) {}
        }
        return new AgendaRange(today, today.plusDays(364));
    }

    boolean includes(String date) {
        try {
            LocalDate value = LocalDate.parse(date);
            return !value.isBefore(first) && !value.isAfter(last);
        } catch (Exception ignored) { return false; }
    }

    static String label(int days) {
        for (int i = 0; i < DAYS.length; i++) if (DAYS[i] == days) return LABELS[i];
        return LABELS[0];
    }

    /**
     * R1：小组件日期文案的纯逻辑入口。非 10 位 ISO 日期不能再 substring(5)，
     * 统一回退「未定日期」，保证日程更新流程不被单条脏数据打爆。
     */
    static String dateLabel(String day, String time, String today) {
        String label;
        if (day != null && day.equals(today)) label = "今天";
        else if (day != null && day.length() >= 10) label = day.substring(5).replace('-', '/');
        else label = "未定日期";
        if (time != null && time.matches("[0-9]{1,2}:[0-9]{2}")) label += " " + time;
        return label;
    }

    static long daysUntil(LocalDate today, LocalDate date) {
        return ChronoUnit.DAYS.between(today, date);
    }

    static String countdown(long days, boolean deadline, boolean done) {
        if (done) return "已完成";
        if (days < 0) return "逾期" + (-days) + "天";
        if (days == 0) return deadline ? "今天截止" : "今天";
        return "剩" + days + "天";
    }

    /** R8：服务端窗口 365 天，兼容 ±1 天，避免差一天就整窗拒收。 */
    static boolean windowMatches(String firstDay, String lastDay) {
        try {
            long days = ChronoUnit.DAYS.between(LocalDate.parse(firstDay), LocalDate.parse(lastDay));
            return Math.abs(days - 364L) <= 1L;
        } catch (Exception ignored) { return false; }
    }

    /** HTTP 状态码 → 冻结错误码字符串；值对应 Metrics.EC_*，不新增机器码。 */
    static String httpFailureCode(int code) {
        if (code == 401) return "AUTH_FAILED";
        if (code == 404) return "NOT_FOUND";
        if (code >= 500) return "SERVER_ERROR";
        if (code >= 300 && code < 400) return "REDIRECT";
        if (code >= 400) return "AUTH_FAILED";
        return "";
    }

    /**
     * D7：异常 → 冻结错误码字符串（值对应 Metrics.EC_*）。AgendaSync 拿到后
     * 再交给 Metrics.errorMessage 生成中文归因，避免各处自造文案。
     */
    static String failureCode(Throwable t) {
        for (Throwable c = t; c != null && c != c.getCause(); c = c.getCause()) {
            if (c instanceof java.io.InterruptedIOException) return "TIMEOUT";
            if (c instanceof javax.net.ssl.SSLException) return "TLS_ERROR";
            if (c instanceof java.net.UnknownHostException) return "NETWORK_UNAVAILABLE";
            if (c instanceof java.net.MalformedURLException) return "BAD_PAYLOAD";
            if (c.getClass().getName().startsWith("org.json")) return "BAD_PAYLOAD";
            if (c instanceof java.io.IOException) return "NETWORK_UNAVAILABLE";
            if (c instanceof IllegalArgumentException || c instanceof java.time.DateTimeException)
                return "BAD_PAYLOAD";
        }
        return "SERVER_ERROR";
    }
}
