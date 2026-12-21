package local.ttfwidget;
import java.time.LocalDate;
import java.math.BigDecimal;
public class BudgetTest {
 static void eq(String got,String want){if(!got.equals(want))throw new AssertionError(got+" != "+want);}
 public static void main(String[] args){
   BigDecimal remain = new BigDecimal("286.40");
   eq(Budget.daily(remain,2).toPlainString(),"143.20");
   eq(Budget.used(remain,400).toPlainString(),"113.60");
   eq(Budget.percent(Budget.usedFraction(remain,400)),"28.4%");
   eq(Budget.percent(Budget.fraction(remain,400)),"71.6%");
   eq(Budget.used(new BigDecimal("500"),400).toPlainString(),"0");
   eq(Budget.percent(Budget.usedFraction(new BigDecimal("500"),400)),"0.0%");
   eq(Budget.percent(Budget.usedFraction(BigDecimal.ZERO,400)),"100.0%");
   if(Budget.used(null,400)!=null)throw new AssertionError("missing bank record must stay missing");
   eq(Integer.toString(Budget.daysLeft(LocalDate.of(2026,11,21))),"2");
   eq(Integer.toString(Budget.daysLeft(LocalDate.of(2026,11,22))),"1");
   eq(Integer.toString(Budget.daysLeft(LocalDate.of(2026,11,23))),"7");
   System.out.println("BudgetTest: 11 checks passed");
 }
}
