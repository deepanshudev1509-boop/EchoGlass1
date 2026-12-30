package com.echoglass.app;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import java.lang.ref.WeakReference;
import org.json.JSONObject;

/**
 * JavaScript bridge exposed as window.EchoGlassNative.
 * Connects the EchoGlass web player with MediaPlaybackService, MediaSession,
 * notification permissions, and battery optimization settings.
 */
public class EchoGlassBridge {

    private static final String PREFS_NAME = "echoglass_native_prefs";
    private static final String KEY_BG_PLAY = "background_play_enabled";
    public static final int REQ_POST_NOTIFICATIONS = 1409;

    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static WeakReference<Activity> activityRef = new WeakReference<>(null);
    private static WeakReference<WebView> webViewRef = new WeakReference<>(null);

    private final Context appContext;

    public EchoGlassBridge(Activity activity, WebView webView) {
        this.appContext = activity.getApplicationContext();
        attach(activity, webView);
    }

    public static void attach(Activity activity, WebView webView) {
        activityRef = new WeakReference<>(activity);
        webViewRef = new WeakReference<>(webView);
    }

    public static boolean isBackgroundPlayEnabled(Context context) {
        if (context == null) return true;
        SharedPreferences prefs = context.getApplicationContext()
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_BG_PLAY, true);
    }

    public static void dispatchCommandToWeb(final String action, final long seekPositionMs) {
        MAIN_HANDLER.post(() -> {
            WebView webView = webViewRef.get();
            if (webView == null) return;
            try {
                String safeAction = JSONObject.quote(action == null ? "" : action);
                String js = "if (window.__echoGlassNativeCommand) { "
                    + "window.__echoGlassNativeCommand(" + safeAction + ", " + seekPositionMs + "); }";
                webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {
                // Ignore if WebView is being torn down
            }
        });
    }

    @JavascriptInterface
    public void updatePlaybackState(
        String title,
        String artist,
        String thumbnailUrl,
        boolean isPlaying,
        double durationMs,
        double positionMs
    ) {
        Intent intent = new Intent(appContext, MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_UPDATE);
        intent.putExtra(MediaPlaybackService.EXTRA_TITLE, title != null ? title : "EchoGlass");
        intent.putExtra(MediaPlaybackService.EXTRA_ARTIST, artist != null ? artist : "");
        intent.putExtra(MediaPlaybackService.EXTRA_THUMBNAIL, thumbnailUrl != null ? thumbnailUrl : "");
        intent.putExtra(MediaPlaybackService.EXTRA_IS_PLAYING, isPlaying);
        intent.putExtra(MediaPlaybackService.EXTRA_DURATION_MS, (long) Math.max(0, durationMs));
        intent.putExtra(MediaPlaybackService.EXTRA_POSITION_MS, (long) Math.max(0, positionMs));

        try {
            if (isPlaying) {
                ContextCompat.startForegroundService(appContext, intent);
            } else if (MediaPlaybackService.isServiceRunning()) {
                appContext.startService(intent);
            }
        } catch (Exception ignored) {
            // Avoid ForegroundServiceStartNotAllowedException on restricted launches
        }
    }

    @JavascriptInterface
    public void stopService() {
        Intent intent = new Intent(appContext, MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_STOP_SILENT);
        try {
            if (MediaPlaybackService.isServiceRunning()) {
                appContext.startService(intent);
            } else {
                appContext.stopService(intent);
            }
        } catch (Exception ignored) {
            // Ignore
        }
    }

    @JavascriptInterface
    public void setBackgroundPlayEnabled(boolean enabled) {
        SharedPreferences prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_BG_PLAY, enabled).apply();
    }

    @JavascriptInterface
    public boolean isBackgroundPlayEnabled() {
        return isBackgroundPlayEnabled(appContext);
    }

    @JavascriptInterface
    public boolean needsNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return false;
        }
        return ContextCompat.checkSelfPermission(
            appContext,
            Manifest.permission.POST_NOTIFICATIONS
        ) != PackageManager.PERMISSION_GRANTED;
    }

    @JavascriptInterface
    public void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        MAIN_HANDLER.post(() -> {
            Activity activity = activityRef.get();
            if (activity == null || activity.isFinishing()) return;
            if (ContextCompat.checkSelfPermission(
                    activity,
                    Manifest.permission.POST_NOTIFICATIONS
                ) != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    activity,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIFICATIONS
                );
            }
        });
    }

    @JavascriptInterface
    public void openBatteryOptimizationSettings() {
        MAIN_HANDLER.post(() -> {
            Activity activity = activityRef.get();
            Context ctx = activity != null ? activity : appContext;
            String pkg = appContext.getPackageName();

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
                    if (pm != null && !pm.isIgnoringBatteryOptimizations(pkg)) {
                        Intent direct = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                        direct.setData(Uri.parse("package:" + pkg));
                        if (!(ctx instanceof Activity)) {
                            direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        }
                        ctx.startActivity(direct);
                        return;
                    }
                }
            } catch (Exception ignored) {
                // Fall back to general battery optimization list
            }

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    Intent listIntent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    if (!(ctx instanceof Activity)) {
                        listIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    }
                    ctx.startActivity(listIntent);
                    return;
                }
            } catch (Exception ignored) {
                // Fall back to app details
            }

            try {
                Intent appSettings = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                appSettings.setData(Uri.parse("package:" + pkg));
                if (!(ctx instanceof Activity)) {
                    appSettings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                }
                ctx.startActivity(appSettings);
            } catch (Exception ignored) {
                // Ignore if device has no settings screen handler
            }
        });
    }
}
