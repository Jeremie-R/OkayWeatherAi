# R8 rules for the release build.
#
# Two things in this app resolve classes at runtime rather than through a
# call site R8 can see, so each needs a rule or the shrinker removes or
# renames something nothing appears to reference.
#
#   1. Capacitor finds a plugin by its @CapacitorPlugin name and invokes a
#      @PluginMethod by reflection from JavaScript.
#   2. Glance and the AppWidget framework instantiate receivers named in the
#      manifest. R8 keeps manifest-named classes itself, but not the
#      Composable and state machinery they reach.
#
# Anything added here is code that stays unobfuscated, so keep the rules as
# narrow as they can be while still being true.

# --- Capacitor bridge ----------------------------------------------------

# The bridge enumerates plugin classes and reads the annotation off them.
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.PluginMethod <methods>;
    public <init>(...);
}

# Plugin's own lifecycle hooks are called by the bridge, not by our code.
-keep public class * extends com.getcapacitor.Plugin {
    public <init>(...);
}

# The annotations themselves have to survive for the lookup above to work.
-keepattributes *Annotation*, RuntimeVisibleAnnotations, AnnotationDefault

# Capacitor and Cordova both reach into their own internals reflectively.
-keep class com.getcapacitor.** { *; }
-keep class org.apache.cordova.** { *; }

# Anything exposed to the WebView's JavaScript.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# --- Glance / home-screen widgets ---------------------------------------

# The receivers are named in AndroidManifest.xml, so R8 keeps the classes,
# but it cannot see that the framework constructs them with no argument.
-keep class com.roberrini.okayweather.widget.*Receiver {
    public <init>();
}

# Glance resolves state definitions and session keys by type.
-keep class androidx.glance.** { *; }
-keep class androidx.datastore.** { *; }

# --- Kotlin --------------------------------------------------------------

# Coroutines' internals and Kotlin's reflection metadata.
-keepclassmembers class kotlinx.coroutines.** { volatile <fields>; }
-keep class kotlin.Metadata { *; }

# --- Crash reports -------------------------------------------------------

# Keep line numbers so Play vitals can symbolicate a stack, and hide the
# original file name, which the line table makes redundant.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
