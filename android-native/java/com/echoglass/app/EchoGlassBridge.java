package com.echoglass.app;

import android.Manifest;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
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
    public void exitApp() {
        MAIN_HANDLER.post(() -> {
            Activity activity = activityRef.get();
            if (activity == null || activity.isFinishing()) return;
            try {
                if (MediaPlaybackService.isCurrentlyPlaying()) {
                    activity.moveTaskToBack(true);
                } else {
                    activity.finish();
                }
            } catch (Exception ignored) {
                // Ignore
            }
        });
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

    private static final String[] ICON_PACK_IDS = new String[]{
        "classic-blue", "neon-gaming", "golden-royal", "pink-dream", "purple-galaxy",
        "green-forest", "red-fire", "orange-sunset", "cyan-ice", "black-amoled",
        "white-minimal", "rainbow-party", "music-note", "headphone", "vinyl-disc",
        "cassette", "guitar", "mic", "dj-disc", "heart-music",
        "star-glow", "crown-royal", "diamond", "flame"
    };

    @JavascriptInterface
    public void setAppIcon(final String iconId) {
        if (iconId == null || iconId.trim().isEmpty()) return;
        final String normalized = iconId.trim().toLowerCase();
        MAIN_HANDLER.post(() -> {
            try {
                PackageManager pm = appContext.getPackageManager();
                String pkg = appContext.getPackageName();
                boolean matched = false;
                for (String id : ICON_PACK_IDS) {
                    if (id.equals(normalized)) {
                        matched = true;
                        break;
                    }
                }
                if (!matched) return;

                String targetAlias = pkg + ".IconAlias_" + normalized.replace('-', '_');
                for (String id : ICON_PACK_IDS) {
                    String aliasClass = pkg + ".IconAlias_" + id.replace('-', '_');
                    int state = aliasClass.equals(targetAlias)
                        ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                        : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
                    pm.setComponentEnabledSetting(
                        new ComponentName(pkg, aliasClass),
                        state,
                        PackageManager.DONT_KILL_APP
                    );
                }
                // Keep MainActivity enabled (launcher intent lives on the IconAlias entries)
                SharedPreferences prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit().putString("active_icon_pack", normalized).apply();
            } catch (Exception ignored) {
                // Ignore if OEM launcher rejects component toggle
            }
        });
    }

    @JavascriptInterface
    public void setCustomPhotoIcon(final String base64DataUrl) {
        if (base64DataUrl == null || base64DataUrl.trim().isEmpty()) return;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        MAIN_HANDLER.post(() -> {
            try {
                ShortcutManager sm = appContext.getSystemService(ShortcutManager.class);
                if (sm == null || !sm.isRequestPinShortcutSupported()) return;

                String payload = base64DataUrl;
                int comma = payload.indexOf(',');
                if (comma != -1) {
                    payload = payload.substring(comma + 1);
                }
                byte[] decoded = Base64.decode(payload, Base64.DEFAULT);
                Bitmap bmp = BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
                if (bmp == null) return;

                Intent launchIntent = new Intent(appContext, MainActivity.class);
                launchIntent.setAction(Intent.ACTION_MAIN);
                launchIntent.addCategory(Intent.CATEGORY_LAUNCHER);

                ShortcutInfo info = new ShortcutInfo.Builder(appContext, "echoglass_custom_photo")
                    .setShortLabel("EchoGlass")
                    .setLongLabel("EchoGlass Music")
                    .setIcon(Icon.createWithBitmap(bmp))
                    .setIntent(launchIntent)
                    .build();

                sm.requestPinShortcut(info, null);
            } catch (Exception ignored) {
                // Ignore if shortcut pinning is unavailable
            }
        });
    }

    // -------------------------------------------------------------------------
    // On-device offline audio downloader (runs on phone IP, no Vercel limits)
    // -------------------------------------------------------------------------
    private static final Pattern VIDEO_ID_PATTERN = Pattern.compile("^[A-Za-z0-9_-]{11}$");
    private static final String ANDROID_VR_UA =
        "com.google.android.apps.youtube.vr.oculus/1.56.21 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/107.0.5284.2)";
    private static final long MAX_OFFLINE_BYTES = 25L * 1024L * 1024L;
    private static final int RANGE_CHUNK_BYTES = 512 * 1024;
    private static final String OFFLINE_DIR_NAME = "echoglass_downloads";

    private static File getOfflineDir(Context context) {
        File dir = new File(context.getApplicationContext().getFilesDir(), OFFLINE_DIR_NAME);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private static File findOfflineFile(Context context, String videoId) {
        if (videoId == null || !VIDEO_ID_PATTERN.matcher(videoId).matches()) return null;
        File dir = getOfflineDir(context);
        File m4a = new File(dir, videoId + ".m4a");
        if (m4a.exists() && m4a.length() > 4096) return m4a;
        File webm = new File(dir, videoId + ".webm");
        if (webm.exists() && webm.length() > 4096) return webm;
        return null;
    }

    private static void emitDownloadProgress(
        final String videoId,
        final int percent,
        final String status,
        final long sizeBytes,
        final String mimeType,
        final String errorMsg
    ) {
        MAIN_HANDLER.post(() -> {
            WebView webView = webViewRef.get();
            if (webView == null) return;
            try {
                String js = "if (window.__echoGlassNativeDownloadProgress) { "
                    + "window.__echoGlassNativeDownloadProgress("
                    + JSONObject.quote(videoId != null ? videoId : "") + ", "
                    + percent + ", "
                    + JSONObject.quote(status != null ? status : "") + ", "
                    + Math.max(0, sizeBytes) + ", "
                    + JSONObject.quote(mimeType != null ? mimeType : "audio/mp4") + ", "
                    + JSONObject.quote(errorMsg != null ? errorMsg : "")
                    + "); }";
                webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {
                // Ignore if WebView is torn down
            }
        });
    }

    @JavascriptInterface
    public boolean hasOfflineSong(String videoId) {
        return findOfflineFile(appContext, videoId) != null;
    }

    @JavascriptInterface
    public boolean deleteOfflineSong(String videoId) {
        if (videoId == null || !VIDEO_ID_PATTERN.matcher(videoId).matches()) return false;
        File dir = getOfflineDir(appContext);
        boolean deleted = false;
        File m4a = new File(dir, videoId + ".m4a");
        if (m4a.exists()) deleted = m4a.delete() || deleted;
        File webm = new File(dir, videoId + ".webm");
        if (webm.exists()) deleted = webm.delete() || deleted;
        File tmp = new File(dir, videoId + ".tmp");
        if (tmp.exists()) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
        }
        return deleted;
    }

    @JavascriptInterface
    public void downloadSongNative(final String videoId, final String quality) {
        downloadSongNativeWithMeta(videoId, quality, "", "");
    }

    @JavascriptInterface
    public void downloadSongNativeWithMeta(
        final String videoId,
        final String quality,
        final String title,
        final String artist
    ) {
        if (videoId == null || !VIDEO_ID_PATTERN.matcher(videoId).matches()) {
            emitDownloadProgress(videoId, 0, "error", 0, "audio/mp4", "Invalid song ID");
            return;
        }
        final boolean preferHigh = "high".equalsIgnoreCase(quality);
        final String safeTitle = title != null ? title.trim() : "";
        final String safeArtist = artist != null ? artist.trim() : "";
        Thread worker = new Thread(
            () -> runNativeDownload(videoId, preferHigh, safeTitle, safeArtist),
            "eg-dl-" + videoId
        );
        worker.setDaemon(true);
        worker.start();
    }

    private static String cleanQueryText(String raw) {
        if (raw == null) return "";
        return raw
            .replaceAll("(?i)\\(.*?(official|video|audio|lyrics|lyric|mv|hd|4k|full song|feat\\.?|ft\\.?).*?\\)", " ")
            .replaceAll("\\[.*?\\]", " ")
            .replaceAll("\\|.*", " ")
            .replaceAll("(?i)\\b(official|video|audio|lyrics|lyric|full song|music video|hd|4k|mp3)\\b", " ")
            .replace("&amp;", "&")
            .replaceAll("\\s+", " ")
            .trim();
    }

    private static String resolveFromSaavnNative(String title, String artist, boolean preferHigh) {
        String cleanTitle = cleanQueryText(title);
        if (cleanTitle.isEmpty()) return null;
        String cleanArtist = cleanQueryText(artist);
        int sep = cleanArtist.indexOf(',');
        if (sep > 0) cleanArtist = cleanArtist.substring(0, sep).trim();

        String[] queries = cleanArtist.isEmpty()
            ? new String[]{cleanTitle}
            : new String[]{cleanTitle + " " + cleanArtist, cleanTitle};
        String lowerTitle = cleanTitle.toLowerCase();
        String[] titleWords = lowerTitle.replaceAll("[^a-z0-9\\s]", " ").trim().split("\\s+");
        String[] artistWords = cleanArtist.isEmpty()
            ? new String[0]
            : cleanArtist.toLowerCase().replaceAll("[^a-z0-9\\s]", " ").trim().split("\\s+");

        String[] saavnMirrors = new String[]{
            "https://saavn-api-tau.vercel.app",
            "https://jiosavan-api-with-playlist.vercel.app",
            "https://saavn.sumit.co"
        };
        for (String mirror : saavnMirrors) {
            for (String q : queries) {
                HttpURLConnection conn = null;
                try {
                    String encoded = java.net.URLEncoder.encode(q, "UTF-8");
                    URL url = new URL(mirror + "/api/search/songs?query=" + encoded + "&limit=6");
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(8000);
                    conn.setReadTimeout(9000);
                    conn.setRequestProperty("Accept", "application/json");
                    if (conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) break;

                StringBuilder sb = new StringBuilder();
                try (BufferedReader br = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
                )) {
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                }

                JSONObject root = new JSONObject(sb.toString());
                JSONObject data = root.optJSONObject("data");
                JSONArray results = data != null ? data.optJSONArray("results") : null;
                if (results == null) continue;

                double bestScore = -1;
                String bestUrl = null;
                for (int i = 0; i < results.length(); i++) {
                    JSONObject item = results.optJSONObject(i);
                    if (item == null) continue;
                    String candTitle = item.optString("name", "").replace("&amp;", "&").toLowerCase();
                    JSONArray dlUrls = item.optJSONArray("downloadUrl");
                    if (dlUrls == null || dlUrls.length() == 0) continue;

                    StringBuilder candArtistsSb = new StringBuilder();
                    JSONObject artistsObj = item.optJSONObject("artists");
                    JSONArray primary = artistsObj != null ? artistsObj.optJSONArray("primary") : null;
                    if (primary != null) {
                        for (int a = 0; a < primary.length(); a++) {
                            JSONObject ao = primary.optJSONObject(a);
                            if (ao != null) candArtistsSb.append(' ').append(ao.optString("name", "").toLowerCase());
                        }
                    }
                    String candArtists = candArtistsSb.toString();

                    int tHits = 0;
                    int tTotal = 0;
                    for (String w : titleWords) {
                        if (w.length() < 2) continue;
                        tTotal++;
                        if (candTitle.contains(w)) tHits++;
                    }
                    if (tTotal > 0 && tHits == 0) continue;

                    int aHits = 0;
                    int aTotal = 0;
                    for (String w : artistWords) {
                        if (w.length() < 2) continue;
                        aTotal++;
                        if (candArtists.contains(w)) aHits++;
                    }
                    double score = (tTotal > 0 ? (tHits * 10.0) / tTotal : 0)
                        + (aTotal > 0 ? (aHits * 6.0) / aTotal : 0)
                        + (candTitle.equals(lowerTitle) ? 3.0 : 0.0);

                    if (score > bestScore && score >= 5.0) {
                        String[] prefs = preferHigh
                            ? new String[]{"320kbps", "160kbps", "96kbps"}
                            : new String[]{"160kbps", "96kbps", "320kbps"};
                        String picked = null;
                        for (String p : prefs) {
                            for (int k = 0; k < dlUrls.length(); k++) {
                                JSONObject uo = dlUrls.optJSONObject(k);
                                if (uo != null && p.equals(uo.optString("quality"))) {
                                    String candidate = uo.optString("url", "");
                                    if (candidate.startsWith("https://")) {
                                        picked = candidate;
                                        break;
                                    }
                                }
                            }
                            if (picked != null) break;
                        }
                        if (picked == null) {
                            JSONObject last = dlUrls.optJSONObject(dlUrls.length() - 1);
                            if (last != null) {
                                String candidate = last.optString("url", "");
                                if (candidate.startsWith("https://")) picked = candidate;
                            }
                        }
                        if (picked != null) {
                            bestScore = score;
                            bestUrl = picked;
                        }
                    }
                }
                if (bestUrl != null) return bestUrl;
            } catch (Exception ignored) {
                break; // try next mirror
            } finally {
                if (conn != null) conn.disconnect();
            }
            }
        }
        return null;
    }

    private void runNativeDownload(String videoId, boolean preferHigh, String title, String artist) {
        File dir = getOfflineDir(appContext);
        File tmpFile = new File(dir, videoId + ".tmp");
        emitDownloadProgress(videoId, 3, "downloading", 0, "audio/mp4", "");

        try {
            // 1. Resolve audio stream URL directly via YouTube ANDROID_VR on the user's phone IP
            String[] endpoints = new String[]{
                "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
                "https://music.youtube.com/youtubei/v1/player?prettyPrint=false"
            };
            String[] regions = new String[]{"IN", "US"};
            String streamUrl = null;
            String mimeType = "audio/mp4";
            long contentLength = 0;
            String lastReason = "Stream unavailable";

            outer:
            for (String endpoint : endpoints) {
                for (String gl : regions) {
                HttpURLConnection conn = null;
                try {
                    URL apiUrl = new URL(endpoint);
                    conn = (HttpURLConnection) apiUrl.openConnection();
                    conn.setRequestMethod("POST");
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(12000);
                    conn.setDoOutput(true);
                    conn.setRequestProperty("Content-Type", "application/json");
                    conn.setRequestProperty("Accept", "application/json");
                    conn.setRequestProperty("User-Agent", ANDROID_VR_UA);

                    JSONObject client = new JSONObject();
                    client.put("clientName", "ANDROID_VR");
                    client.put("clientVersion", "1.56.21");
                    client.put("deviceMake", "Oculus");
                    client.put("deviceModel", "Quest 3");
                    client.put("osName", "Android");
                    client.put("osVersion", "12");
                    client.put("androidSdkVersion", 32);
                    client.put("hl", "en");
                    client.put("gl", gl);

                    JSONObject context = new JSONObject();
                    context.put("client", client);

                    JSONObject payload = new JSONObject();
                    payload.put("videoId", videoId);
                    payload.put("context", context);
                    payload.put("contentCheckOk", true);
                    payload.put("racyCheckOk", true);

                    byte[] body = payload.toString().getBytes(StandardCharsets.UTF_8);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(body);
                    }

                    int code = conn.getResponseCode();
                    if (code < 200 || code >= 300) continue;

                    StringBuilder sb = new StringBuilder();
                    try (BufferedReader br = new BufferedReader(
                        new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
                    )) {
                        String line;
                        while ((line = br.readLine()) != null) {
                            sb.append(line);
                        }
                    }

                    JSONObject json = new JSONObject(sb.toString());
                    JSONObject playability = json.optJSONObject("playabilityStatus");
                    if (playability != null && !"OK".equals(playability.optString("status"))) {
                        lastReason = playability.optString("reason", "Song unavailable for download");
                        continue;
                    }

                    JSONObject streaming = json.optJSONObject("streamingData");
                    JSONArray adaptive = streaming != null ? streaming.optJSONArray("adaptiveFormats") : null;
                    if (adaptive == null) continue;

                    JSONObject bestM4a = null;
                    JSONObject bestAny = null;
                    int bestM4aScore = Integer.MIN_VALUE;
                    int bestAnyScore = Integer.MIN_VALUE;

                    for (int i = 0; i < adaptive.length(); i++) {
                        JSONObject f = adaptive.optJSONObject(i);
                        if (f == null) continue;
                        String mt = f.optString("mimeType", "");
                        String u = f.optString("url", "");
                        if (u.isEmpty() || !u.startsWith("https://")) continue;
                        if (!mt.startsWith("audio/")) continue;

                        int br = f.optInt("bitrate", 0);
                        int score = preferHigh ? br : (br >= 96000 && br <= 145000 ? 1_000_000 - Math.abs(br - 128000) : br);
                        if (score > bestAnyScore) {
                            bestAnyScore = score;
                            bestAny = f;
                        }
                        if ((mt.contains("mp4") || mt.contains("m4a")) && score > bestM4aScore) {
                            bestM4aScore = score;
                            bestM4a = f;
                        }
                    }

                    JSONObject picked = bestM4a != null ? bestM4a : bestAny;
                    if (picked != null) {
                        streamUrl = picked.optString("url");
                        mimeType = picked.optString("mimeType", "audio/mp4").split(";")[0].trim();
                        contentLength = picked.optLong("contentLength", 0);
                        break outer;
                    }
                } catch (Exception e) {
                    lastReason = e.getMessage() != null ? e.getMessage() : "Network error";
                } finally {
                    if (conn != null) conn.disconnect();
                }
                }
            }

            // 1b. Public AAC fallback if YouTube blocked or returned no audio stream
            if ((streamUrl == null || streamUrl.isEmpty()) && !title.isEmpty()) {
                String fallbackUrl = resolveFromSaavnNative(title, artist, preferHigh);
                if (fallbackUrl != null && !fallbackUrl.isEmpty()) {
                    streamUrl = fallbackUrl;
                    mimeType = "audio/mp4";
                    contentLength = 0;
                }
            }

            if (streamUrl == null || streamUrl.isEmpty()) {
                emitDownloadProgress(videoId, 0, "error", 0, mimeType, lastReason);
                return;
            }

            if (contentLength > MAX_OFFLINE_BYTES) {
                emitDownloadProgress(videoId, 0, "error", 0, mimeType, "Song too large for offline storage");
                return;
            }

            emitDownloadProgress(videoId, 8, "downloading", 0, mimeType, "");

            // 2. Download via 512 KB Range chunks so YouTube never throttles the stream
            if (tmpFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                tmpFile.delete();
            }

            long downloaded = 0;
            long totalBytes = contentLength;
            int lastReportedPct = 8;
            byte[] buffer = new byte[16 * 1024];

            try (FileOutputStream fos = new FileOutputStream(tmpFile)) {
                String activeUrl = streamUrl;
                int redirectCount = 0;
                while (totalBytes == 0 || downloaded < totalBytes) {
                    long rangeEnd = totalBytes > 0
                        ? Math.min(downloaded + RANGE_CHUNK_BYTES - 1, totalBytes - 1)
                        : downloaded + RANGE_CHUNK_BYTES - 1;

                    HttpURLConnection dlConn = null;
                    try {
                        dlConn = (HttpURLConnection) new URL(activeUrl).openConnection();
                        dlConn.setRequestMethod("GET");
                        dlConn.setInstanceFollowRedirects(true);
                        dlConn.setConnectTimeout(10000);
                        dlConn.setReadTimeout(15000);
                        dlConn.setRequestProperty("User-Agent", ANDROID_VR_UA);
                        dlConn.setRequestProperty("Range", "bytes=" + downloaded + "-" + rangeEnd);

                        int status = dlConn.getResponseCode();
                        if ((status == 301 || status == 302 || status == 303 || status == 307 || status == 308)
                            && redirectCount < 4) {
                            String loc = dlConn.getHeaderField("Location");
                            if (loc != null && loc.startsWith("https://")) {
                                activeUrl = loc;
                                redirectCount++;
                                continue;
                            }
                        }
                        if (status != 200 && status != 206) {
                            throw new Exception("HTTP " + status);
                        }

                        if (totalBytes <= 0) {
                            String cr = dlConn.getHeaderField("Content-Range");
                            if (cr != null) {
                                int slash = cr.lastIndexOf('/');
                                if (slash >= 0 && slash < cr.length() - 1) {
                                    try {
                                        totalBytes = Long.parseLong(cr.substring(slash + 1).trim());
                                    } catch (NumberFormatException ignored) {
                                        // keep 0
                                    }
                                }
                            }
                            if (totalBytes <= 0 && status == 200) {
                                String cl = dlConn.getHeaderField("Content-Length");
                                if (cl != null) {
                                    try {
                                        long parsedCl = Long.parseLong(cl.trim());
                                        if (parsedCl > 0) totalBytes = parsedCl;
                                    } catch (NumberFormatException ignored) {
                                        // keep 0
                                    }
                                }
                            }
                        }

                        if (totalBytes > MAX_OFFLINE_BYTES) {
                            throw new Exception("Song too large for offline storage");
                        }

                        long chunkRead = 0;
                        try (InputStream is = dlConn.getInputStream()) {
                            int n;
                            while ((n = is.read(buffer)) != -1) {
                                fos.write(buffer, 0, n);
                                downloaded += n;
                                chunkRead += n;
                                if (downloaded > MAX_OFFLINE_BYTES) {
                                    throw new Exception("Song too large");
                                }
                                if (totalBytes > 0) {
                                    int pct = (int) Math.min(96, Math.max(8, (downloaded * 88L) / totalBytes + 8));
                                    if (pct != lastReportedPct) {
                                        lastReportedPct = pct;
                                        emitDownloadProgress(videoId, pct, "downloading", downloaded, mimeType, "");
                                    }
                                }
                            }
                        }

                        if (chunkRead == 0) break;
                        if (status == 200) break;
                        if (chunkRead < RANGE_CHUNK_BYTES && totalBytes == 0) break;
                    } finally {
                        if (dlConn != null) dlConn.disconnect();
                    }
                }
                fos.flush();
            }

            if (downloaded < 4096) {
                //noinspection ResultOfMethodCallIgnored
                tmpFile.delete();
                emitDownloadProgress(videoId, 0, "error", 0, mimeType, "Audio stream incomplete");
                return;
            }

            String ext = mimeType.contains("webm") ? ".webm" : ".m4a";
            File finalFile = new File(dir, videoId + ext);
            deleteOfflineSongFilesExceptTmp(dir, videoId);
            if (!tmpFile.renameTo(finalFile)) {
                // Fallback copy if rename fails
                try (FileInputStream in = new FileInputStream(tmpFile);
                     FileOutputStream out = new FileOutputStream(finalFile)) {
                    int n;
                    while ((n = in.read(buffer)) != -1) out.write(buffer, 0, n);
                }
                //noinspection ResultOfMethodCallIgnored
                tmpFile.delete();
            }

            emitDownloadProgress(videoId, 100, "done", finalFile.length(), mimeType, "");
        } catch (Exception e) {
            if (tmpFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                tmpFile.delete();
            }
            emitDownloadProgress(
                videoId,
                0,
                "error",
                0,
                "audio/mp4",
                e.getMessage() != null ? e.getMessage() : "Download failed"
            );
        }
    }

    private static void deleteOfflineSongFilesExceptTmp(File dir, String videoId) {
        File m4a = new File(dir, videoId + ".m4a");
        if (m4a.exists()) {
            //noinspection ResultOfMethodCallIgnored
            m4a.delete();
        }
        File webm = new File(dir, videoId + ".webm");
        if (webm.exists()) {
            //noinspection ResultOfMethodCallIgnored
            webm.delete();
        }
    }

    private static final Pattern OFFLINE_PATH_PATTERN = Pattern.compile("^/__offline/([A-Za-z0-9_-]{11})(?:\\.(m4a|webm))?$");

    public static WebResourceResponse maybeServeOfflineAudio(Context context, WebResourceRequest request) {
        if (context == null || request == null || request.getUrl() == null) return null;
        String path = request.getUrl().getPath();
        if (path == null || !path.startsWith("/__offline/")) return null;

        Matcher matcher = OFFLINE_PATH_PATTERN.matcher(path);
        if (!matcher.matches()) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
        }

        String videoId = matcher.group(1);
        File file = findOfflineFile(context, videoId);
        if (file == null || !file.exists()) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
        }

        String mime = file.getName().endsWith(".webm") ? "audio/webm" : "audio/mp4";
        long totalLen = file.length();
        long start = 0;
        long end = totalLen - 1;
        boolean isPartial = false;

        Map<String, String> reqHeaders = request.getRequestHeaders();
        String rangeHeader = reqHeaders != null ? reqHeaders.get("Range") : null;
        if (rangeHeader == null && reqHeaders != null) {
            rangeHeader = reqHeaders.get("range");
        }
        if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
            String spec = rangeHeader.substring(6).trim();
            int dash = spec.indexOf('-');
            if (dash >= 0) {
                try {
                    String sPart = spec.substring(0, dash).trim();
                    String ePart = spec.substring(dash + 1).trim();
                    if (!sPart.isEmpty()) start = Long.parseLong(sPart);
                    if (!ePart.isEmpty()) end = Long.parseLong(ePart);
                    if (end >= totalLen) end = totalLen - 1;
                    if (start <= end && start >= 0) isPartial = true;
                } catch (NumberFormatException ignored) {
                    isPartial = false;
                }
            }
        }

        long contentLen = (end - start) + 1;
        Map<String, String> headers = new HashMap<>();
        headers.put("Accept-Ranges", "bytes");
        headers.put("Content-Type", mime);
        headers.put("Content-Length", String.valueOf(contentLen));
        headers.put("Access-Control-Allow-Origin", "*");
        if (isPartial) {
            headers.put("Content-Range", "bytes " + start + "-" + end + "/" + totalLen);
        }

        try {
            FileInputStream fis = new FileInputStream(file);
            if (start > 0) {
                long skipped = 0;
                while (skipped < start) {
                    long s = fis.skip(start - skipped);
                    if (s <= 0) break;
                    skipped += s;
                }
            }
            final InputStream bounded = new BoundedFileInputStream(fis, contentLen);
            return new WebResourceResponse(
                mime,
                null,
                isPartial ? 206 : 200,
                isPartial ? "Partial Content" : "OK",
                headers,
                bounded
            );
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 500, "Error", null, null);
        }
    }

    /** Caps an InputStream to exact byte length so HTTP 206 Range responses match Content-Length. */
    private static final class BoundedFileInputStream extends InputStream {
        private final InputStream delegate;
        private long remaining;

        BoundedFileInputStream(InputStream delegate, long maxBytes) {
            this.delegate = delegate;
            this.remaining = Math.max(0, maxBytes);
        }

        @Override
        public int read() throws java.io.IOException {
            if (remaining <= 0) return -1;
            int b = delegate.read();
            if (b != -1) remaining--;
            return b;
        }

        @Override
        public int read(byte[] b, int off, int len) throws java.io.IOException {
            if (remaining <= 0) return -1;
            int toRead = (int) Math.min(len, remaining);
            int n = delegate.read(b, off, toRead);
            if (n > 0) remaining -= n;
            return n;
        }

        @Override
        public void close() throws java.io.IOException {
            delegate.close();
        }
    }
}
