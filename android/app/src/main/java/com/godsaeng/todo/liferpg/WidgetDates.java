package com.godsaeng.todo.liferpg;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.Locale;
import java.util.TimeZone;

public final class WidgetDates {
    private WidgetDates() { }
    public static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new java.util.Date()); }
    public static long serial(String value) {
        if (value == null || !value.matches("\\d{4}-\\d{2}-\\d{2}")) throw new IllegalArgumentException("Invalid date");
        String[] p = value.split("-"); Calendar c = new GregorianCalendar(TimeZone.getTimeZone("UTC")); c.clear(); c.setLenient(false);
        c.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2])); return c.getTimeInMillis() / 86400000L;
    }
    public static long remaining(String target, String today) { return serial(target) - serial(today); }
    public static String label(long days) { return days < 0 ? "기한 초과 " + (-days) + "일" : days == 0 ? "오늘 마감" : "D-" + days; }
}
