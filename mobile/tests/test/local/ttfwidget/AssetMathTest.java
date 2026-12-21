package local.ttfwidget;

import java.math.BigDecimal;
import java.util.Locale;

/** 资产口径纯 JDK 回归测试。 */
public final class AssetMathTest {
    private static int passed = 0;

    private static void check(boolean condition, String name) {
        if (!condition) throw new AssertionError("FAIL: " + name);
        passed++;
    }

    public static void main(String[] args) {
        if (!AssetMath.bankAccountKey("中国建设银行", "1240").equals(AssetMath.bankAccountKey("建行", "1240"))
                || AssetMath.bankAccountKey("中国建设银行", "1240").equals(AssetMath.bankAccountKey("中国银行", "1240"))
                || !AssetMath.olderBalance(100, true, 200, false)
                || !AssetMath.olderBalance(200, true, 200, false)
                || AssetMath.olderBalance(201, true, 200, false)
                || AssetMath.olderBalance(200, false, 200, true))
            throw new AssertionError("Bank identity, scan ordering, or calibration precedence");

        check(AssetMath.bankKind("中国银行") == 1, "中国银行归为中行");
        check(AssetMath.bankKind("中行") == 1, "中行简称归为中行");
        check(AssetMath.bankKind("中国建设银行") == 2, "中国建设银行归为建行");
        check(AssetMath.bankKind("建设银行") == 2, "建设银行简称归为建行");
        check(AssetMath.bankKind("CCB") == 2, "CCB 归为建行");
        check(AssetMath.bankKind("招商银行") == 0, "其它银行不混入两卡");

        BigDecimal total = AssetMath.total("19339.73", "5759.41", "3210.00");
        check("28309.14".equals(total.toPlainString()), "总资产 = 基金 + 中行 + 建行");
        check("25099.14".equals(AssetMath.total("19339.73", "5759.41", null).toPlainString()),
            "缺建行时只加已录入的卡");
        check(AssetMath.total(null, "5759.41", "3210.00") == null, "基金缺失时总资产未知");
        check(AssetMath.total("19339.73", null, null).toPlainString().equals("19339.73"),
            "两卡都缺时仍显示基金但不伪装成完整资产");

        check("3309.14".equals(AssetMath.monthSaving("19339.73", "5759.41", "3210.00", "25000").toPlainString()),
            "本月攒下 = 当前总资产 − 上月末");
        check("-500.00".equals(AssetMath.monthSaving("19500.00", "0", "0", "20000").toPlainString()),
            "总资产下降时本月攒下为负");
        check(AssetMath.monthSaving("19339.73", "5759.41", "3210.00", null) == null,
            "没有上月末基线时返回 null，不显示 0");
        check(AssetMath.monthSaving(null, "5759.41", "3210.00", "25000") == null,
            "基金缺失时本月攒下未知");

        check("1,234.50".equals(AssetMath.fmt(new BigDecimal("1234.5"))), "金额两位小数千分位");
        check("-1,000.00".equals(AssetMath.signed(new BigDecimal("-1000"))), "负值保留负号");
        check("1,000.00".equals(AssetMath.signed(new BigDecimal("1000"))), "正值不加正号");
        check("5,759".equals(AssetMath.fmtInt(new BigDecimal("5759.41"))), "桌面两卡余额按元取整");
        check("3,210".equals(AssetMath.fmtInt(new BigDecimal("3210.00"))), "整数余额不加小数");

        System.out.println(String.format(Locale.CHINA, "PASS: 资产口径 %d 项断言通过", passed));
    }
}
