# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# Capacitor discovers plugin methods/annotations reflectively through the WebView bridge.
# Plugin implementations also provide consumer rules; keep the runtime metadata explicit.
-keepattributes RuntimeVisibleAnnotations,RuntimeInvisibleAnnotations,AnnotationDefault
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep,allowoptimization @com.getcapacitor.annotation.CapacitorPlugin class com.godsaeng.todo.liferpg.GodsaengPlugin {
    public <init>();
    @com.getcapacitor.PluginMethod public <methods>;
}

# Keep the home-widget component identity stable across app updates.
-keep,allowoptimization class com.godsaeng.todo.liferpg.TodoWidgetProvider {
    public <init>();
    public void onUpdate(...);
    public void onReceive(...);
    public void onAppWidgetOptionsChanged(...);
}
