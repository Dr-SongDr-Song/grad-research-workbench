package local.ttfwidget;

/** Deadline severity based solely on calendar-day distance, independent of importance. */
final class AgendaUrgency {
    static final int DONE = 0, RED = 1, ORANGE = 2, YELLOW = 3, GREEN = 4;
    private AgendaUrgency() {}
    static int level(long days, boolean completed) {
        if (completed) return DONE;
        if (days <= 0) return RED;
        if (days <= 7) return ORANGE;
        if (days <= 30) return YELLOW;
        return GREEN;
    }
}
