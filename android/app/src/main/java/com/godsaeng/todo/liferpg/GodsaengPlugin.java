package com.godsaeng.todo.liferpg;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "Godsaeng")
public class GodsaengPlugin extends Plugin {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static final String ALIAS = "godsaeng_notion_v1";
    private SharedPreferences config() { return getContext().getSharedPreferences("notion_connection", Context.MODE_PRIVATE); }
    private SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null);
        if (!store.containsAlias(ALIAS)) {
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            generator.generateKey();
        }
        return (SecretKey) store.getKey(ALIAS, null);
    }
    private String encrypt(String text) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key());
        return Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(cipher.doFinal(text.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }
    private String token() throws Exception {
        String saved = config().getString("secret", ""); if (saved.isEmpty()) throw new Exception(UiText.t(getContext(), "노션 연결 키를 먼저 입력해주세요."));
        String[] parts = saved.split(":"); Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
        return new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }
    @PluginMethod
    public void setLanguage(PluginCall call) {
        String language=call.getString("language", "ko");
        if (!(language.equals("ko") || language.equals("en") || language.equals("ja") || language.equals("zh") || language.equals("zh-Hant") || language.equals("vi") || language.equals("th") || language.equals("id") || language.equals("es"))) { call.reject("Unsupported language"); return; }
        getContext().getSharedPreferences("ui_language", android.content.Context.MODE_PRIVATE).edit().putString("language",language).apply();
        TodoWidgetProvider.refresh(getContext()); PomodoroWidgetProvider.refresh(getContext()); call.resolve();
    }
    @PluginMethod public void getConfig(PluginCall call) {
        JSObject result = new JSObject(); result.put("configured", config().contains("secret")); result.put("pageId", config().getString("pageId", "")); call.resolve(result);
    }
    @PluginMethod public void saveConfig(PluginCall call) {
        worker.execute(() -> { try {
            String page = call.getString("pageId", ""); String secret = call.getString("token", "").trim();
            if (!page.matches("[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}")) throw new Exception(UiText.t(getContext(), "노션 페이지 주소를 확인해주세요."));
            SharedPreferences.Editor edit = config().edit().putString("pageId", page);
            if (!secret.isEmpty()) edit.putString("secret", encrypt(secret));
            else if (!config().contains("secret")) throw new Exception(UiText.t(getContext(), "처음 연결할 때는 노션 연결 키가 필요합니다."));
            if (!edit.commit()) throw new Exception(UiText.t(getContext(), "연결 정보를 저장하지 못했습니다.")); call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); } });
    }
    @PluginMethod public void disconnect(PluginCall call) {
        worker.execute(() -> { config().edit().clear().commit(); call.resolve(); });
    }
    private static class NotionRejected extends Exception { NotionRejected(String message) { super(message); } }
    private JSONObject request(String path, String secret) throws Exception { return request(path, secret, null); }
    private JSONObject request(String path, String secret, JSONObject payload) throws Exception {
        // Only Notion's fixed HTTPS API origin is allowed; never follow redirects with a token.
        HttpURLConnection conn = (HttpURLConnection) new URL("https://api.notion.com/v1/" + path).openConnection();
        conn.setInstanceFollowRedirects(false); conn.setConnectTimeout(15000); conn.setReadTimeout(20000);
        conn.setRequestProperty("Authorization", "Bearer " + secret); conn.setRequestProperty("Notion-Version", "2025-09-03");
        try {
            Thread.sleep(350);
            if (payload != null) {
                conn.setRequestMethod("PATCH"); conn.setDoOutput(true); conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                try (java.io.OutputStream out = conn.getOutputStream()) { out.write(payload.toString().getBytes(StandardCharsets.UTF_8)); }
            }
            int code = conn.getResponseCode();
            if (code == 401) throw new NotionRejected(UiText.t(getContext(), "노션 연결 키가 올바르지 않습니다. 연결 설정에서 다시 입력해주세요."));
            if (code == 403 || code == 404) throw new NotionRejected(UiText.t(getContext(), "페이지에 접근하거나 수정할 권한이 없습니다. 노션 연결에 콘텐츠 읽기·업데이트 권한을 허용하고 페이지 연결을 확인해주세요."));
            if (code == 429) throw new NotionRejected(UiText.t(getContext(), "노션 요청이 많습니다. 잠시 후 다시 동기화해주세요."));
            if (code < 200 || code >= 300) throw new NotionRejected(UiText.t(getContext(), "노션 응답 오류 (") + code + UiText.t(getContext(), "). 기존 목록은 유지됩니다."));
            try (InputStream stream = conn.getInputStream()) {
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream(); byte[] bytes = new byte[8192]; int n;
                while ((n = stream.read(bytes)) != -1) { out.write(bytes, 0, n); if (out.size() > 4000000) throw new Exception(UiText.t(getContext(), "노션 페이지가 너무 큽니다. 비축분 전용 페이지를 연결해주세요.")); }
                return new JSONObject(out.toString("UTF-8"));
            }
        } finally { conn.disconnect(); }
    }
    private String richText(JSONArray values) {
        if (values == null) return ""; StringBuilder text = new StringBuilder();
        for (int i = 0; i < values.length(); i++) {
            JSONObject value = values.optJSONObject(i); if (value == null) continue;
            JSONObject mention = value.optJSONObject("mention"); JSONObject date = mention == null ? null : mention.optJSONObject("date");
            text.append(date != null ? date.optString("start", "") : value.optString("plain_text", value.optJSONObject("text") == null ? "" : value.optJSONObject("text").optString("content", "")));
        }
        return text.toString();
    }
    private void children(String parent, String secret, JSONArray output, int depth) throws Exception {
        if (depth > 8) throw new Exception("노션 목록의 중첩이 너무 깊습니다. 별도 페이지로 정리해주세요.");
        String cursor = "";
        do {
            JSONObject response = request("blocks/" + parent + "/children?page_size=100" + (cursor.isEmpty() ? "" : "&start_cursor=" + java.net.URLEncoder.encode(cursor, "UTF-8")), secret);
            JSONArray rows = response.getJSONArray("results");
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.getJSONObject(i); if (row.optBoolean("archived") || row.optBoolean("in_trash")) continue;
                String type = row.optString("type"), id = row.getString("id"); JSONObject content = row.optJSONObject(type);
                if (content == null) continue;
                JSONObject item = new JSONObject(); item.put("id", id); item.put("parentId", parent); item.put("type", type); item.put("depth", depth); item.put("editedAt", row.optString("last_edited_time"));
                String text = richText(content.optJSONArray("rich_text"));
                if (type.equals("table_row")) { JSONArray cells = content.optJSONArray("cells"); if (cells != null) for (int c = 0; c < cells.length(); c++) text += (c == 0 ? "" : " | ") + richText(cells.optJSONArray(c)); }
                item.put("text", text); item.put("checked", content.optBoolean("checked")); output.put(item);
                if (output.length() > 1500) throw new Exception(UiText.t(getContext(), "페이지 항목이 1,500개를 넘습니다. 비축분 전용 페이지를 연결해주세요."));
                if (row.optBoolean("has_children") && !type.equals("child_page") && !type.equals("child_database") && !type.equals("table")) children(id, secret, output, depth + 1);
            }
            cursor = response.optBoolean("has_more") ? response.optString("next_cursor", "") : "";
        } while (!cursor.isEmpty());
    }
    private void ensureDailyHeading(String page, String date, String secret) throws Exception {
        if(!date.matches("20[0-9]{2}-[0-9]{2}-[0-9]{2}"))return;
        JSONArray blocks=new JSONArray();children(page,secret,blocks,0);
        String label="오늘 할 일 · "+date;
        for(int i=0;i<blocks.length();i++){JSONObject b=blocks.getJSONObject(i);if(b.optInt("depth")==0&&b.optString("type").startsWith("heading_")&&b.optString("text").equals(label))return;}
        SharedPreferences journal=getContext().getSharedPreferences("notion_daily_headings",Context.MODE_PRIVATE);String key=page+"_"+date;
        if(journal.getBoolean(key,false))throw new Exception("오늘 날짜 제목 생성 결과를 확인해주세요. 노션에서 '"+label+"' 제목을 직접 만들면 연결됩니다.");
        if(!journal.edit().putBoolean(key,true).commit())throw new Exception(UiText.t(getContext(), "날짜 제목 요청을 보관하지 못했습니다."));
        JSONObject heading=new JSONObject().put("object","block").put("type","heading_2").put("heading_2",new JSONObject().put("rich_text",new JSONArray().put(new JSONObject().put("type","text").put("text",new JSONObject().put("content",label)))));
        try{request("blocks/"+page+"/children",secret,new JSONObject().put("children",new JSONArray().put(heading)));}
        catch(NotionRejected e){if(!e.getMessage().contains("(5"))journal.edit().remove(key).commit();throw e;}
    }
    @PluginMethod public void readPage(PluginCall call) {
        worker.execute(() -> { try {
            String page = config().getString("pageId", ""); if (page.isEmpty()) throw new Exception(UiText.t(getContext(), "노션 페이지를 먼저 연결해주세요."));
            String secret=token(), warning="";try{ensureDailyHeading(page,call.getString("date", ""),secret);}catch(Exception e){warning=e.getMessage();}
            JSONArray blocks = new JSONArray(); children(page, secret, blocks, 0);
            JSObject result = new JSObject(); result.put("pageId", page); result.put("blocks", blocks);result.put("journalWarning",warning); call.resolve(result);
        } catch (Exception e) { call.reject(e.getMessage() == null ? UiText.t(getContext(), "동기화에 실패했습니다. 네트워크와 연결 키를 확인해주세요.") : e.getMessage()); } });
    }
    @PluginMethod public void writeBlock(PluginCall call) {
        worker.execute(() -> { try {
            String page = config().getString("pageId", ""), requestedPage = call.getString("pageId", ""), id = call.getString("blockId", "");
            if (!page.equals(requestedPage) || page.isEmpty() || !id.matches("[a-fA-F0-9-]{32,36}")) throw new Exception(UiText.t(getContext(), "연결된 페이지와 항목을 확인해주세요."));
            String secret = token(); JSONObject block = request("blocks/" + id, secret), ancestor = block;
            boolean belongs = false;
            for (int depth = 0; depth < 10; depth++) {
                JSONObject parent = ancestor.optJSONObject("parent"); if (parent == null) break;
                String parentId = parent.optString("page_id", parent.optString("block_id", ""));
                if (parentId.replace("-", "").equals(page.replace("-", ""))) { belongs = true; break; }
                if (!parent.has("block_id")) break;
                ancestor = request("blocks/" + parentId, secret);
            }
            if (!belongs || block.optBoolean("archived") || block.optBoolean("in_trash")) throw new Exception(UiText.t(getContext(), "원문이 삭제되었거나 다른 페이지로 이동했습니다. 노션에서 확인해주세요."));
            String type = block.optString("type"); JSONObject content = block.optJSONObject(type);
            if (!(type.equals("to_do") || type.equals("bulleted_list_item") || type.equals("numbered_list_item") || type.equals("paragraph"))) throw new Exception(UiText.t(getContext(), "이 종류의 항목은 노션에서 수정해주세요."));
            String currentText = richText(content.optJSONArray("rich_text")); boolean currentChecked = content.optBoolean("checked");
            String desiredText = call.getString("text"); Boolean desiredChecked = call.getBoolean("checked");
            boolean already = (desiredText == null || desiredText.equals(currentText)) && (desiredChecked == null || desiredChecked == currentChecked);
            if (!already && (!currentText.equals(call.getString("expectedText", "")) || currentChecked != call.getBoolean("expectedChecked", false))) throw new Exception(UiText.t(getContext(), "노션 원문도 변경되었습니다. 대기 변경을 취소하고 새로 동기화한 뒤 다시 수정해주세요."));
            if (!already) {
                JSONObject patch = new JSONObject();
                if (desiredText != null) {
                    if (desiredText.trim().isEmpty() || desiredText.length() > 2000) throw new Exception(UiText.t(getContext(), "내용은 1~2,000자로 입력해주세요."));
                    patch.put("rich_text", new JSONArray().put(new JSONObject().put("type", "text").put("text", new JSONObject().put("content", desiredText))));
                }
                if (desiredChecked != null) { if (!type.equals("to_do")) throw new Exception(UiText.t(getContext(), "체크 완료는 노션의 할 일 목록 블록에서만 지원합니다.")); patch.put("checked", desiredChecked); }
                request("blocks/" + id, secret, new JSONObject().put(type, patch));
            }
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage() == null ? UiText.t(getContext(), "전송하지 못했습니다. 변경은 기기에 보관됩니다.") : e.getMessage()); } });
    }
    @PluginMethod public void createBlock(PluginCall call) {
        worker.execute(() -> { try {
            String page=config().getString("pageId", ""), operation=call.getString("operationId", ""), destination=call.getString("destination", ""), text=call.getString("text", ""), date=call.getString("date", "");
            if (page.isEmpty() || !page.equals(call.getString("pageId", "")) || !operation.matches("[a-zA-Z0-9_-]{8,100}") || !(destination.equals("today")||destination.equals("buffer")) || text.trim().isEmpty() || text.length()>2000 || !date.matches("20[0-9]{2}-[0-9]{2}-[0-9]{2}")) throw new Exception(UiText.t(getContext(), "추가할 노션 항목을 확인해주세요."));
            SharedPreferences receipts=getContext().getSharedPreferences("notion_create_receipts", Context.MODE_PRIVATE);
            String receiptKey=page+"_"+operation, saved=receipts.getString(receiptKey, "");
            if (saved.startsWith("done:")) { JSObject result=new JSObject();result.put("blockId",saved.substring(5));call.resolve(result);return; }
            if (saved.equals("started")) throw new Exception(UiText.t(getContext(), "이전 추가 요청의 성공 여부를 확인할 수 없습니다. 중복 생성을 막기 위해 재전송을 멈췄습니다. 노션 원문을 확인한 뒤 대기 변경 취소를 눌러주세요."));
            String secret=token(); JSONArray blocks=new JSONArray();children(page,secret,blocks,0);
            String after="";
            for(int i=0;i<blocks.length();i++){JSONObject b=blocks.getJSONObject(i);String label=b.optString("text").replaceAll("\\s", "");if(b.optInt("depth")==0&&b.optString("type").startsWith("heading_")&&(destination.equals("today")?(label.matches(".*오늘(?:의)?할일.*")&&label.contains(date)):label.contains("비축분"))){after=b.getString("id");break;}}
            JSONArray children=new JSONArray();
            if(after.isEmpty())children.put(new JSONObject().put("object","block").put("type","heading_2").put("heading_2",new JSONObject().put("rich_text",new JSONArray().put(new JSONObject().put("type","text").put("text",new JSONObject().put("content",destination.equals("today")?"오늘 할 일 · "+date:"비축분"))))));
            children.put(new JSONObject().put("object","block").put("type","to_do").put("to_do",new JSONObject().put("rich_text",new JSONArray().put(new JSONObject().put("type","text").put("text",new JSONObject().put("content",text)))).put("checked",call.getBoolean("checked",false))));
            JSONObject payload=new JSONObject().put("children",children);if(!after.isEmpty())payload.put("after",after);
            if(!receipts.edit().putString(receiptKey,"started").commit())throw new Exception(UiText.t(getContext(), "추가 요청을 저장하지 못했습니다."));
            JSONObject response;
            try { response=request("blocks/"+page+"/children",secret,payload); }
            catch(NotionRejected e){if(!e.getMessage().contains("(5"))receipts.edit().remove(receiptKey).commit();throw e;}
            JSONArray results=response.getJSONArray("results");String id=results.getJSONObject(results.length()-1).getString("id");
            if(!receipts.edit().putString(receiptKey,"done:"+id).commit())throw new Exception(UiText.t(getContext(), "생성 결과를 저장하지 못했습니다. 노션 원문을 확인해주세요."));
            JSObject result=new JSObject();result.put("blockId",id);call.resolve(result);
        }catch(Exception e){call.reject(e.getMessage()==null?UiText.t(getContext(), "노션에 추가하지 못했습니다. 전송 대기에서 확인해주세요."):e.getMessage());} });
    }
    @PluginMethod public void deleteBlock(PluginCall call) {
        worker.execute(() -> { try {
            String page = config().getString("pageId", ""), id = call.getString("blockId", "");
            if (page.isEmpty() || !id.matches("[a-fA-F0-9-]{32,36}")) { call.resolve(); return; }
            String secret = token();
            HttpURLConnection conn = (HttpURLConnection) new URL("https://api.notion.com/v1/blocks/" + id).openConnection();
            conn.setInstanceFollowRedirects(false); conn.setConnectTimeout(15000); conn.setReadTimeout(20000);
            conn.setRequestMethod("DELETE");
            conn.setRequestProperty("Authorization", "Bearer " + secret);
            conn.setRequestProperty("Notion-Version", "2025-09-03");
            try {
                Thread.sleep(200);
                int code = conn.getResponseCode();
                if (code == 404 || (code >= 200 && code < 300)) { call.resolve(); return; }
                call.reject(UiText.t(getContext(), "노션 삭제 오류 (") + code + ")");
            } finally { conn.disconnect(); }
        } catch (Exception e) { call.resolve(); } });
    }
    @PluginMethod public void updateWidget(PluginCall call) {
        JSObject snapshot = call.getObject("snapshot");
        if (snapshot == null) { call.reject(UiText.t(getContext(), "위젯 데이터가 없습니다.")); return; }
        getContext().getSharedPreferences("widget_data", Context.MODE_PRIVATE).edit().putString("snapshot", snapshot.toString()).apply();
        TodoWidgetProvider.refresh(getContext()); call.resolve();
    }
    @PluginMethod public void requestWidget(PluginCall call) {
        boolean supported = android.os.Build.VERSION.SDK_INT >= 26 && AppWidgetManager.getInstance(getContext()).isRequestPinAppWidgetSupported();
        if (supported) AppWidgetManager.getInstance(getContext()).requestPinAppWidget(new ComponentName(getContext(), TodoWidgetProvider.class), null, null);
        JSObject result = new JSObject(); result.put("supported", supported); call.resolve(result);
    }
    @PluginMethod public void updatePomodoroWidget(PluginCall call) {
        JSObject snapshot = call.getObject("snapshot");
        if (snapshot == null) { call.reject(UiText.t(getContext(), "뽀모도로 위젯 데이터가 없습니다.")); return; }
        getContext().getSharedPreferences("pomo_widget_data", Context.MODE_PRIVATE).edit().putString("snapshot", snapshot.toString()).apply();
        PomodoroWidgetProvider.refresh(getContext()); call.resolve();
    }
    @PluginMethod public void requestPomodoroWidget(PluginCall call) {
        boolean supported = android.os.Build.VERSION.SDK_INT >= 26 && AppWidgetManager.getInstance(getContext()).isRequestPinAppWidgetSupported();
        if (supported) AppWidgetManager.getInstance(getContext()).requestPinAppWidget(new ComponentName(getContext(), PomodoroWidgetProvider.class), null, null);
        JSObject result = new JSObject(); result.put("supported", supported); call.resolve(result);
    }
    @PluginMethod public void consumeTarget(PluginCall call) {
        String target = getActivity().getIntent().getStringExtra("widgetTarget"); getActivity().getIntent().removeExtra("widgetTarget");
        JSObject result = new JSObject(); result.put("target", target == null ? "" : target); call.resolve(result);
    }
    @PluginMethod public void openNotion(PluginCall call) {
        String page = call.getString("pageId", ""), block = call.getString("blockId", "");
        if (!page.matches("[a-fA-F0-9-]{32,36}") || !block.matches("[a-fA-F0-9-]{32,36}")) { call.reject(UiText.t(getContext(), "노션 항목 주소를 확인해주세요.")); return; }
        try { getActivity().startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://www.notion.so/" + page.replace("-", "") + "#" + block.replace("-", "")))); call.resolve(); }
        catch (Exception e) { call.reject(UiText.t(getContext(), "노션을 열 수 없습니다. 노션 앱 또는 브라우저를 확인해주세요.")); }
    }
    @Override protected void handleOnResume() { getBridge().triggerWindowJSEvent("godsaengResume"); }
    @Override protected void handleOnDestroy() { worker.shutdownNow(); }
}
