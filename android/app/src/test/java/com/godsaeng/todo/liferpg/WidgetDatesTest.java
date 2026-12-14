package com.godsaeng.todo.liferpg;
import static org.junit.Assert.*;
import org.junit.Test;
public class WidgetDatesTest {
    @Test public void deadlinesCrossMonthAndLeapYear() {
        assertEquals(1, WidgetDates.remaining("2026-11-01", "2026-10-31"));
        assertEquals(2, WidgetDates.remaining("2028-03-01", "2028-02-28"));
        assertEquals(-2, WidgetDates.remaining("2026-10-21", "2026-10-23"));
    }
    @Test public void labelsDistinguishTodayOverdueAndUpcoming() {
        assertEquals("오늘 마감", WidgetDates.label(0));
        assertEquals("D-3", WidgetDates.label(3));
        assertEquals("기한 초과 2일", WidgetDates.label(-2));
    }
    @Test(expected = IllegalArgumentException.class) public void invalidDatesRejected() { WidgetDates.serial("2026-02-30"); }
}
