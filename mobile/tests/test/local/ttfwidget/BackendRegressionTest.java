package local.ttfwidget;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Map;

/**
 * Phase2B 后端修复的集中回归测试（纯 JDK）。
 * 由 AgendaRangeTest.main 调用，因此不需要改动既有测试运行列表。
 */
public final class BackendRegressionTest {
    private static int passed = 0;

    private static void check(boolean ok, String name) {
        if (!ok) throw new AssertionError("FAIL: " + name);
        passed++;
    }

    public static void run() {
        // ===== D6：快照地址归一化 =====
        check("https://host/snapshot.json".equals(AssetMath.snapshotUrl("https://host")), "D6 无斜杠基址");
        check("https://host/snapshot.json".equals(AssetMath.snapshotUrl("https://host/")), "D6 已有斜杠基址");
        check("https://host/data/snapshot.json".equals(AssetMath.snapshotUrl("https://host/data")), "D6 目录路径不粘连");
        check("https://host/snapshot.json".equals(AssetMath.snapshotUrl("https://host/snapshot.json")), "D6 历史完整 URL 不重复拼接");
        check("snapshot.json".equals(AssetMath.snapshotUrl(null)), "D6 空配置安全降级");

        check("19339.73".equals(AssetMath.snapshotTotal("19339.73")), "总资产支持小数字符串");
        check("19339.73".equals(AssetMath.snapshotTotal(19339.73)), "总资产支持 JSON 数字");
        check("0".equals(AssetMath.snapshotTotal(0)), "总资产支持零");
        check("-12.30".equals(AssetMath.snapshotTotal("-12.30")), "总资产支持负数");
        check("10000000.25".equals(AssetMath.snapshotTotal(1.000000025E7)), "JSON 数字转为普通小数");
        check("0.000001".equals(AssetMath.snapshotTotal("1e-6")), "小数指数转为普通小数");
        check(AssetMath.snapshotTotal(null) == null, "总资产缺失或为 null 时拒绝");
        check(AssetMath.snapshotTotal("unavailable") == null, "总资产含异常文字时拒绝");
        check(AssetMath.snapshotTotal(true) == null, "总资产为布尔值时拒绝");
        check(AssetMath.snapshotTotal(Map.of("amount", 1)) == null, "总资产为对象时拒绝");
        check(AssetMath.snapshotTotal(" ") == null, "总资产为空白时拒绝");
        check(AssetMath.snapshotTotal(Double.NaN) == null, "总资产为非有限数值时拒绝");
        check(AssetMath.snapshotTotal("1e1000000") == null, "无法显示的超长整数拒绝");
        check(AssetMath.snapshotTotal("1e-1000000") == null, "无法显示的超长小数拒绝");

        // ===== B9：AssetMath.num 脏值不抛异常、不伪装成 0 =====
        check(AssetMath.num(null) == null, "B9 num(null)");
        check(AssetMath.num("") == null, "B9 num(空串)");
        check(AssetMath.num("   ") == null, "B9 num(空白)");
        check(AssetMath.num("1E3") == null, "B9 科学计数按缺失处理");
        check(AssetMath.num(new String(new char[100]).replace('\0', '9')) == null, "B9 超长数字拒绝");
        check(new BigDecimal("-12.30").compareTo(AssetMath.num("-12.30")) == 0, "B9 负值仍可解析");
        check(new BigDecimal("1234.56").compareTo(AssetMath.num("1,234.56元")) == 0, "B9 千分位与元字兼容");

        // ===== R1：非法日期文案降级 =====
        check("未定日期".equals(AgendaRange.dateLabel("2026-1", "", "2026-01-01")), "R1 短日期不 substring");
        check("未定日期 09:05".equals(AgendaRange.dateLabel(null, "09:05", "2026-01-01")), "R1 空日期保留时间");
        check("12/30 09:05".equals(AgendaRange.dateLabel("2026-12-30", "09:05", "2026-12-29")), "R1 合法日期转换");
        check("今天".equals(AgendaRange.dateLabel("2026-12-30", "", "2026-12-30")), "R1 今天标签");

        // ===== R8：服务端 365 天窗口 ±1 天容差 =====
        check(AgendaRange.windowMatches("2026-01-01", "2026-12-31"), "R8 标准 364 天间隔");
        check(AgendaRange.windowMatches("2026-01-01", "2027-01-01"), "R8 +1 天");
        check(AgendaRange.windowMatches("2026-01-01", "2026-12-30"), "R8 -1 天");
        check(!AgendaRange.windowMatches("2026-01-01", "2026-12-29"), "R8 -2 天拒收");
        check(!AgendaRange.windowMatches("bad", "2026-12-31"), "R8 坏日期拒收");

        // ===== D7：异常归因分类 + HTTP 码分类 =====
        check("TIMEOUT".equals(AgendaRange.failureCode(new SocketTimeoutException())), "D7 超时归因");
        check("TLS_ERROR".equals(AgendaRange.failureCode(new javax.net.ssl.SSLException("tls"))), "D7 TLS 归因");
        check("NETWORK_UNAVAILABLE".equals(AgendaRange.failureCode(new UnknownHostException())), "D7 DNS 归因");
        check("BAD_PAYLOAD".equals(AgendaRange.failureCode(new IllegalArgumentException("bad json"))), "D7 坏载荷归因");
        check("SERVER_ERROR".equals(AgendaRange.failureCode(new IllegalStateException())), "D7 未知异常兜底");
        check("AUTH_FAILED".equals(AgendaRange.httpFailureCode(401)), "D7 401 归因");
        check("NOT_FOUND".equals(AgendaRange.httpFailureCode(404)), "D7 404 归因");
        check("SERVER_ERROR".equals(AgendaRange.httpFailureCode(503)), "D7 5xx 归因");
        check("REDIRECT".equals(AgendaRange.httpFailureCode(302)), "D7 3xx 归因");
        check("".equals(AgendaRange.httpFailureCode(200)), "D7 200 不归因");

        // ===== 源码契约：确认生产类确实调用了上述纯逻辑与 Metrics 冻结语义 =====
        String refresh = source("android/src/local/ttfwidget/Refresh.java");
        check(refresh.contains("AssetMath.snapshotUrl(task.base)"), "D6 Refresh 调用归一化");
        check(refresh.contains("AssetMath.snapshotTotal(j.opt(MAIN_KEY))"), "Refresh 校验总资产");
        check(refresh.contains("return Metrics.utcMillis(iso);"), "R9 parseMillis 复用 Metrics.utcMillis");
        String agendaSync = source("android/src/local/ttfwidget/AgendaSync.java");
        check(agendaSync.contains("Metrics.errorMessage(code)"), "D7 AgendaSync 复用 Metrics 文案");
        check(agendaSync.contains("AgendaRange.failureCode(failure)"), "D7 AgendaSync 分类异常");
        check(agendaSync.contains("AgendaRange.httpFailureCode(code)"), "D7 AgendaSync 分类 HTTP 码");
        check(agendaSync.contains("AgendaRange.windowMatches"), "R8 AgendaSync 使用容差窗口");
        check(agendaSync.contains("catch (Exception failure)"), "D7 不再空 catch 吞异常");
        check(source("android/src/local/ttfwidget/ResearchAgenda.java").contains("AgendaRange.dateLabel"),
            "R1 ResearchAgenda 委托日期校验");
        String receiver = source("android/src/local/ttfwidget/SmsReceiver.java");
        check(receiver.contains("r.canWriteBalance()") && receiver.contains("sms.canWriteBalance()"),
            "银行短信实时和补扫路径都校验余额");
        check(!receiver.contains("BankCashLedger"), "短信处理只写银行卡余额");
        check(refresh.contains("j.remove(\"bankFundFlows\")") && refresh.contains("j.remove(\"bankFundFlowsComplete\")"),
            "基金快照保存前移除银行卡往来明细");

        System.out.println("BackendRegressionTest: " + passed + " checks passed");
    }

    private static String source(String relative) {
        // 从 class 输出目录反推源码根目录，避免依赖 java 进程的当前目录。
        try {
            Path classes = Paths.get(BackendRegressionTest.class.getProtectionDomain()
                    .getCodeSource().getLocation().toURI());
            Path root = classes;
            for (int i = 0; i < 4 && root != null; i++) {
                Path candidate = root.resolve(relative);
                if (Files.exists(candidate))
                    return new String(Files.readAllBytes(candidate), StandardCharsets.UTF_8);
                root = root.getParent();
            }
        } catch (Exception ignored) { }
        return "";
    }
}
