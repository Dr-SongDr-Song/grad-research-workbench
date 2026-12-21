package local.ttfwidget;
public class AgendaUrgencyTest {
    static void check(long d, boolean done, int expected) {
        if (AgendaUrgency.level(d, done) != expected)
            throw new AssertionError("days=" + d + ", done=" + done + " => " + AgendaUrgency.level(d, done));
    }
    public static void main(String[] args) {
        check(-4,false,AgendaUrgency.RED);
        check(0,false,AgendaUrgency.RED);
        check(1,false,AgendaUrgency.ORANGE);
        check(7,false,AgendaUrgency.ORANGE);
        check(8,false,AgendaUrgency.YELLOW);
        check(30,false,AgendaUrgency.YELLOW);
        check(31,false,AgendaUrgency.GREEN);
        check(90,false,AgendaUrgency.GREEN);
        check(0,true,AgendaUrgency.DONE);
        System.out.println("Agenda urgency: 9 boundary tests passed");
    }
}
