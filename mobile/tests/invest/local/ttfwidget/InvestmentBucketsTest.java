package local.ttfwidget;
import android.content.Context;
import java.math.BigDecimal;
import java.time.ZoneId;
import java.time.ZonedDateTime;
public final class InvestmentBucketsTest {
    static long when(int year, int mon, int day, int h, int m) {
        return ZonedDateTime.of(year, mon, day, h, m, 0, 0, ZoneId.of("Asia/Shanghai")).toInstant().toEpochMilli();
    }
    static void is(boolean condition, String msg) { if (!condition) throw new AssertionError(msg); }
    public static void main(String[] args) {
        Context ctx = new Context();
        long d21 = when(2026, 11, 21, 22, 0);
        long d22 = when(2026, 11, 22, 14, 0);
        is(InvestmentBuckets.value(ctx, InvestmentBuckets.GROWTH) == null, "no invented group");
        InvestmentBuckets.set(ctx, InvestmentBuckets.GROWTH, new BigDecimal("1000.00"), d21);
        is(InvestmentBuckets.valueOn(ctx, InvestmentBuckets.GROWTH, d22) == null, "no carrying forward of a manual value");
        is(InvestmentBuckets.yesterday(ctx, InvestmentBuckets.GROWTH, new BigDecimal("1200"), d22)
            .formatted().equals("+¥200.00 (+20.00%)"), "growth positive daily delta");
        InvestmentBuckets.set(ctx, InvestmentBuckets.GROWTH, new BigDecimal("900"), d22);
        is(InvestmentBuckets.yesterday(ctx, InvestmentBuckets.GROWTH, new BigDecimal("900"), d22)
            .formatted().equals("-¥100.00 (-10.00%)"), "negative daily delta");
        is(InvestmentBuckets.yesterday(ctx, InvestmentBuckets.STABLE, new BigDecimal("1"), d22) == null,
            "no stable data");
        InvestmentBuckets.recordCash(ctx, new BigDecimal("800"), d21, d22);
        is(InvestmentBuckets.yesterday(ctx, InvestmentBuckets.CASH, new BigDecimal("850"), d22) == null,
            "stale snapshot must not create yesterday history");
        InvestmentBuckets.recordCash(ctx, new BigDecimal("800"), d21, d21);
        is(InvestmentBuckets.yesterday(ctx, InvestmentBuckets.CASH, new BigDecimal("850"), d22)
            .formatted().equals("+¥50.00 (+6.25%)"), "cash verified snapshot");
        is(InvestmentBuckets.valueOn(ctx, InvestmentBuckets.CASH, d22) == null, "no invented current cash");
        InvestmentBuckets.recordCash(ctx, new BigDecimal("850"), d22, d22);
        is(InvestmentBuckets.valueOn(ctx, InvestmentBuckets.CASH, d22).equals(new BigDecimal("850")), "fresh cash record");
        InvestmentBuckets.set(ctx, InvestmentBuckets.GROWTH, new BigDecimal("1200"), d22);
        is(InvestmentBuckets.valueOn(ctx, InvestmentBuckets.GROWTH, d22).equals(new BigDecimal("1200")), "new manual value");
        is(AssetDelta.between(new BigDecimal("100"), BigDecimal.ZERO).formatted().equals("+¥100.00"),
            "zero baseline has an amount difference and no percentage");
        AssetHistory.record(ctx, new BigDecimal("19000"), when(2026, 10, 30, 22, 0));
        is(AssetHistory.monthlyDelta(ctx, new BigDecimal("20000"), d22) == null,
            "no approximate last-month baseline");
        ArchiveCache.replace(ctx, java.util.Collections.singletonMap("total:2026-10-31", "19400"));
        is(AssetHistory.exactLastMonthEnd(ctx, d22).equals("19400"), "computer history is available as fallback");
        is(!AssetHistory.archiveRecords(ctx).containsKey("2026-10-31"), "computer cache is not re-exported as phone data");
        AssetHistory.record(ctx, new BigDecimal("19500"), when(2026, 10, 31, 22, 0));
        is(AssetHistory.monthlyDelta(ctx, new BigDecimal("20000"), d22)
            .formatted().equals("+¥500.00 (+2.56%)"), "month-end comparison");
        is(AssetHistory.prevMonthShort(d22).equals("10/31"), "correct month end");
        System.out.println("INVEST TESTS OK");
    }
}
