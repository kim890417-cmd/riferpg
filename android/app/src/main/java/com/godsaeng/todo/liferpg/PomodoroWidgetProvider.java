package com.godsaeng.todo.liferpg;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.widget.RemoteViews;
import org.json.JSONObject;

public class PomodoroWidgetProvider extends AppWidgetProvider {
    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PomodoroWidgetProvider.class));
        for (int id : ids) {
            render(context, manager, id);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) {
            render(context, manager, id);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        render(context, manager, id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (Intent.ACTION_DATE_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)) {
            refresh(context);
        }
    }

    private static PendingIntent open(Context context, String target, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class)
                .setAction("com.godsaeng.todo.liferpg.OPEN_" + target)
                .putExtra("widgetTarget", target)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static String formatHms(long totalSeconds) {
        long safe = Math.max(0, totalSeconds);
        long h = safe / 3600;
        long m = (safe % 3600) / 60;
        long s = safe % 60;
        return String.format(java.util.Locale.ROOT, "%02d:%02d:%02d", h, m, s);
    }

    private static String formatMmSs(long totalSeconds) {
        long safe = Math.max(0, totalSeconds);
        long m = safe / 60;
        long s = safe % 60;
        return String.format(java.util.Locale.ROOT, "%02d:%02d", m, s);
    }

    private static void render(Context context, AppWidgetManager manager, int id) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_pomodoro);
        views.setOnClickPendingIntent(R.id.pomo_widget_root, open(context, "pomodoro", 81));
        views.setOnClickPendingIntent(R.id.pomo_widget_toggle_btn, open(context, "pomodoro_toggle", 82));
        views.setOnClickPendingIntent(R.id.pomo_widget_open_btn, open(context, "pomodoro", 83));

        String today = WidgetDates.today();
        try {
            String raw = context.getSharedPreferences("pomo_widget_data", Context.MODE_PRIVATE).getString("snapshot", "{}");
            JSONObject data = new JSONObject(raw);
            String savedDate = data.optString("date", "");
            boolean sameDay = today.equals(savedDate);

            String subject = data.optString("subject", "공부");
            if (subject.trim().isEmpty()) subject = "공부";

            long studySec = sameDay ? data.optLong("todayStudySeconds", 0) : 0;
            int pomoCount = sameDay ? data.optInt("completedCountToday", 0) : 0;
            boolean isRunning = data.optBoolean("isRunning", false);
            String mode = data.optString("mode", "focus");
            long timeLeft = data.optLong("timeLeft", 1500);
            long updatedAt = data.optLong("updatedAt", 0);

            // 실행 중이면 마지막 저장 시점 이후 경과 초 반영
            if (isRunning && updatedAt > 0) {
                long elapsed = Math.max(0, (System.currentTimeMillis() - updatedAt) / 1000);
                if ("focus".equals(mode) || "stopwatch".equals(mode)) {
                    studySec += elapsed;
                }
                if ("focus".equals(mode) || "break".equals(mode) || "longBreak".equals(mode)) {
                    timeLeft = Math.max(0, timeLeft - elapsed);
                }
            }

            views.setTextViewText(R.id.pomo_widget_title, "🍅 갓생 뽀모도로 · " + today.substring(5).replace('-', '/'));
            views.setTextViewText(R.id.pomo_widget_subject, "📚 " + subject);
            views.setTextViewText(R.id.pomo_widget_study_label, isRunning ? "🔥 오늘 공부시간 (측정 중)" : "오늘 총 공부시간");
            views.setTextViewText(R.id.pomo_widget_study_time, formatHms(studySec));
            views.setTextColor(R.id.pomo_widget_study_time, isRunning ? Color.parseColor("#6ee7b7") : Color.WHITE);

            String statusText;
            if (isRunning) {
                if ("stopwatch".equals(mode)) {
                    statusText = "⏱ 열품타 측정 중  |  오늘 🍅 " + pomoCount + "회";
                } else if ("focus".equals(mode)) {
                    statusText = "🔥 집중 " + formatMmSs(timeLeft) + " 남음  |  오늘 🍅 " + pomoCount + "회";
                } else {
                    statusText = "☕ 휴식 " + formatMmSs(timeLeft) + " 남음  |  오늘 🍅 " + pomoCount + "회";
                }
                views.setTextViewText(R.id.pomo_widget_toggle_btn, "⏸ 일시정지");
                views.setInt(R.id.pomo_widget_toggle_btn, "setBackgroundColor", Color.parseColor("#d97706"));
            } else {
                String modeLabel = "stopwatch".equals(mode) ? "스톱워치 대기" : ("준비 " + formatMmSs(timeLeft));
                statusText = modeLabel + "  |  오늘 🍅 " + pomoCount + "회";
                views.setTextViewText(R.id.pomo_widget_toggle_btn, "▶ 집중 시작");
                views.setInt(R.id.pomo_widget_toggle_btn, "setBackgroundColor", Color.parseColor("#059669"));
            }
            views.setTextViewText(R.id.pomo_widget_status, statusText);
        } catch (Exception e) {
            views.setTextViewText(R.id.pomo_widget_status, "탭해서 뽀모도로 집중을 시작하세요");
        }
        manager.updateAppWidget(id, views);
    }
}
