package com.godsaeng.todo.liferpg;
import android.content.Context;
import org.json.JSONObject;
import java.util.Locale;
public final class UiText {
 private static final java.util.Map<String,JSONObject> dictionaries=new java.util.concurrent.ConcurrentHashMap<>();
 public static String language(Context c){String v=c.getSharedPreferences("ui_language",Context.MODE_PRIVATE).getString("language","auto");if(v.equals("auto")){Locale locale=Locale.getDefault();v=locale.getLanguage();if(v.equals("zh")&&!locale.getScript().equals("Hans")&&(locale.getScript().equals("Hant")||java.util.Arrays.asList("TW","HK","MO").contains(locale.getCountry())))v="zh-Hant";}if(v.equals("in"))v="id";return java.util.Arrays.asList("ko","en","ja","zh","zh-Hant","vi","th","id","es").contains(v)?v:"en";}
 public static boolean english(Context c){return language(c).equals("en");}
 public static String t(Context c,String text){String lang=language(c);if(lang.equals("ko"))return text;try{JSONObject dictionary=dictionaries.get(lang);if(dictionary==null){String asset=lang.equals("en")?"public/js/i18n-native.json":"public/js/locales/"+lang+".json";try(java.io.InputStream in=c.getAssets().open(asset)){java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();byte[] bytes=new byte[4096];int n;while((n=in.read(bytes))!=-1)out.write(bytes,0,n);dictionary=new JSONObject(out.toString("UTF-8"));dictionaries.put(lang,dictionary);}}return dictionary.optString(text,text);}catch(Exception ignored){return text;}}
 public static String deadline(Context c,long days){return days<0?String.format(Locale.ROOT,t(c,"기한 초과 %d일"),-days):days==0?t(c,"오늘 마감"):"D-"+days;}
 private UiText(){}
}
