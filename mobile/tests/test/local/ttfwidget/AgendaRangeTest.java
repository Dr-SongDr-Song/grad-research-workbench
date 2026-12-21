package local.ttfwidget;

import java.time.LocalDate;

public final class AgendaRangeTest {
    public static void main(String[] args) {
        LocalDate today = LocalDate.of(2026, 12, 30);
        AgendaRange week = AgendaRange.of(today, 7, "", "");
        check(week.includes("2026-12-30"));
        check(week.includes("2027-01-05"));
        check(!week.includes("2027-01-06"));
        check(!week.includes("2026-12-29"));
        check(!week.includes("2026-02-31"));
        AgendaRange one = AgendaRange.of(today, 1, "", "");
        check(one.includes(today.toString()));
        check(!one.includes("2026-12-31"));
        AgendaRange custom = AgendaRange.of(today, -1, "2027-01-04", "2027-02-02");
        check(custom.includes("2027-01-04"));
        check(custom.includes("2027-02-02"));
        check(!custom.includes("2027-02-03"));
        check(!custom.includes("2027-01-03"));
        AgendaRange reversed = AgendaRange.of(today, -1, "2027-01-05", "2027-01-02");
        check(reversed.includes("2027-01-05"));
        check(!reversed.includes("2027-01-04"));
        check(AgendaRange.of(today, -1, "invalid", "invalid").includes(today.toString()));
        check(AgendaRange.validDays(123) == 0);
        check(AgendaRange.validDays(-1) == -1);
        check(AgendaRange.daysUntil(today, LocalDate.of(2027, 2, 1)) == 33);
        check("剩33天".equals(AgendaRange.countdown(33, true, false)));
        check("今天截止".equals(AgendaRange.countdown(0, true, false)));
        check("逾期2天".equals(AgendaRange.countdown(-2, true, false)));
        check("已完成".equals(AgendaRange.countdown(-1, true, true)));
        BackendRegressionTest.run();   // Phase2B 后端修复回归（挂接既有运行列表）
        System.out.println("AgendaRangeTest: 21 date and countdown checks passed");
    }

    private static void check(boolean condition) {
        if (!condition) throw new AssertionError("Agenda range boundary regression");
    }
}
