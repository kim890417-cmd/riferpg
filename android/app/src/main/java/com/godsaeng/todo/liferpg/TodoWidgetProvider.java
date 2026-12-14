package com.godsaeng.todo.liferpg;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class TodoWidgetProvider extends AppWidgetProvider {
    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (int id : manager.getAppWidgetIds(new ComponentName(context, TodoWidgetProvider.class))) render(context, manager, id);
    }
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) { for (int id : ids) render(context, manager, id); }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) { render(context, manager, id); }
    @Override public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (Intent.ACTION_DATE_CHANGED.equals(intent.getAction()) || Intent.ACTION_TIMEZONE_CHANGED.equals(intent.getAction()) || Intent.ACTION_TIME_CHANGED.equals(intent.getAction())) refresh(context);
    }
    private static PendingIntent open(Context context, String target) {
        Intent intent = new Intent(context, MainActivity.class).setAction("com.godsaeng.todo.liferpg.OPEN_" + target).putExtra("widgetTarget", target).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(context, target.equals("buffer") ? 71 : 72, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private static void row(Context context, RemoteViews views, int container, String title, String label, int color, String target) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_todo_row);
        row.setTextViewText(R.id.widget_row_title, title); row.setTextViewText(R.id.widget_row_label, label); row.setTextColor(R.id.widget_row_label, color);
        row.setOnClickPendingIntent(R.id.widget_row, open(context, target)); views.addView(container, row);
    }
    private static void render(Context context, AppWidgetManager manager, int id) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_todo);
        boolean en=UiText.english(context);
        views.setTextViewText(R.id.widget_brand, UiText.t(context,"갓생투두"));
        views.setTextViewText(R.id.widget_task_heading, UiText.t(context,"오늘 할 일"));
        views.setTextViewText(R.id.widget_buffer_heading, UiText.t(context,"비축분 · 기한 도래"));
        String today = WidgetDates.today(); views.setTextViewText(R.id.widget_date, today.substring(5).replace('-', '/'));
        views.setOnClickPendingIntent(R.id.widget_root, open(context, "quests"));
        views.setOnClickPendingIntent(R.id.widget_buffer_heading, open(context, "buffer")); views.setOnClickPendingIntent(R.id.widget_open, open(context, "buffer"));
        views.removeAllViews(R.id.widget_tasks); views.removeAllViews(R.id.widget_deadlines);
        int height = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 230);
        int rows = height >= 274 ? 3 : height >= 222 ? 2 : 1;
        try {
            String raw = context.getSharedPreferences("widget_data", Context.MODE_PRIVATE).getString("snapshot", "{}"); JSONObject data = new JSONObject(raw);
            JSONArray days = data.optJSONArray("days"); JSONArray tasks = data.optJSONArray("routines");
            if (days != null) for (int i = 0; i < days.length(); i++) if (today.equals(days.getJSONObject(i).optString("date"))) tasks = days.getJSONObject(i).optJSONArray("tasks");
            int taskCount = tasks == null ? 0 : tasks.length();
            for (int i = 0; i < Math.min(rows, taskCount); i++) row(context, views, R.id.widget_tasks, "□  " + tasks.getJSONObject(i).optString("title"), "", Color.WHITE, "quests");
            if (taskCount == 0) row(context, views, R.id.widget_tasks, data.has("updatedAt") ? UiText.t(context, "오늘 남은 할 일이 없어요") : UiText.t(context, "앱을 열어 목록을 불러오세요"), "", Color.GRAY, "quests");
            List<JSONObject> due = new ArrayList<>(); JSONArray plans = data.optJSONArray("bufferPlans");
            if (plans != null) for (int i = 0; i < plans.length(); i++) { JSONObject p = plans.getJSONObject(i); try { if (WidgetDates.remaining(p.optString("date"), today) <= 3) due.add(p); } catch (IllegalArgumentException ignored) { } }
            due.sort(Comparator.comparing(p -> p.optString("date")));
            for (int i = 0; i < Math.min(rows, due.size()); i++) { JSONObject p = due.get(i); long d = WidgetDates.remaining(p.optString("date"), today); row(context, views, R.id.widget_deadlines, p.optString("title"), UiText.deadline(context, d), Color.parseColor(d <= 0 ? "#fda4af" : "#fcd34d"), "buffer"); }
            if (due.isEmpty()) row(context, views, R.id.widget_deadlines, UiText.t(context, "D-3 이내 비축분이 없어요"), "", Color.GRAY, "buffer");
            views.setTextViewText(R.id.widget_summary, String.format(java.util.Locale.ROOT,UiText.t(context,"할 일 %d · 기한 도래 %d  |  앱 열기 ›"),taskCount,due.size()));
            long saved = data.optLong("updatedAt", 0); String freshness = saved == 0 ? UiText.t(context,"앱 연결 필요") : UiText.t(context,"앱 저장 ") + new java.text.SimpleDateFormat("MM/dd HH:mm", java.util.Locale.KOREA).format(new java.util.Date(saved));
            views.setTextViewText(R.id.widget_open, freshness);
        } catch (Exception e) { views.setTextViewText(R.id.widget_summary, UiText.t(context, "앱을 열어 위젯 데이터를 갱신해주세요")); }
        manager.updateAppWidget(id, views);
    }
}
