package com.echoglass.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.util.Base64;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.graphics.ColorUtils;
import androidx.media.app.NotificationCompat.MediaStyle;
import androidx.media.session.MediaButtonReceiver;
import androidx.palette.graphics.Palette;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Foreground media playback service managing MediaSession, lock-screen metadata,
 * earphone/Bluetooth controls, cover-art colorized MediaStyle notification,
 * and CPU/Wi-Fi wake locks while audio plays in the background.
 */
public class MediaPlaybackService extends Service {

    public static final String CHANNEL_ID = "echoglass_playback";
    public static final int NOTIFICATION_ID = 4101;

    public static final String ACTION_UPDATE = "com.echoglass.app.action.UPDATE";
    public static final String ACTION_PLAY = "com.echoglass.app.action.PLAY";
    public static final String ACTION_PAUSE = "com.echoglass.app.action.PAUSE";
    public static final String ACTION_TOGGLE = "com.echoglass.app.action.TOGGLE";
    public static final String ACTION_NEXT = "com.echoglass.app.action.NEXT";
    public static final String ACTION_PREV = "com.echoglass.app.action.PREV";
    public static final String ACTION_STOP = "com.echoglass.app.action.STOP";
    public static final String ACTION_STOP_SILENT = "com.echoglass.app.action.STOP_SILENT";

    public static final String EXTRA_TITLE = "extra_title";
    public static final String EXTRA_ARTIST = "extra_artist";
    public static final String EXTRA_THUMBNAIL = "extra_thumbnail";
    public static final String EXTRA_IS_PLAYING = "extra_is_playing";
    public static final String EXTRA_DURATION_MS = "extra_duration_ms";
    public static final String EXTRA_POSITION_MS = "extra_position_ms";

    private static final int DEFAULT_COLOR = Color.parseColor("#0F1B2E");
    private static final long WAKELOCK_TIMEOUT_MS = 2L * 60L * 60L * 1000L; // 2 hours safe cap

    private static volatile boolean running = false;
    private static volatile boolean playingState = false;

    private MediaSessionCompat mediaSession;
    private NotificationManager notificationManager;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private final ExecutorService artExecutor = Executors.newSingleThreadExecutor();

    private String currentTitle = "EchoGlass";
    private String currentArtist = "";
    private String currentThumbnailUrl = "";
    private String lastRequestedArtUrl = "";
    private Bitmap cachedArtwork = null;
    private Bitmap defaultArtwork = null;
    private int cachedAccentColor = DEFAULT_COLOR;
    private boolean isPlaying = false;
    private long durationMs = 0L;
    private long positionMs = 0L;

    public static boolean isServiceRunning() {
        return running;
    }

    public static boolean isCurrentlyPlaying() {
        return running && playingState;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        createNotificationChannel();

        try {
            defaultArtwork = BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);
        } catch (Exception ignored) {
            defaultArtwork = null;
        }

        mediaSession = new MediaSessionCompat(this, "EchoGlassMediaSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                isPlaying = true;
                playingState = true;
                acquireLocks();
                updateSessionState();
                showNotification(true);
                EchoGlassBridge.dispatchCommandToWeb("play", -1);
            }

            @Override
            public void onPause() {
                isPlaying = false;
                playingState = false;
                releaseLocks();
                updateSessionState();
                showNotification(false);
                EchoGlassBridge.dispatchCommandToWeb("pause", -1);
            }

            @Override
            public void onSkipToNext() {
                EchoGlassBridge.dispatchCommandToWeb("next", -1);
            }

            @Override
            public void onSkipToPrevious() {
                EchoGlassBridge.dispatchCommandToWeb("prev", -1);
            }

            @Override
            public void onStop() {
                handleStop(true);
            }

            @Override
            public void onSeekTo(long pos) {
                positionMs = Math.max(0L, pos);
                updateSessionState();
                EchoGlassBridge.dispatchCommandToWeb("seek", positionMs);
            }
        });
        mediaSession.setActive(true);
        initLocks();
    }

    private void initLocks() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "EchoGlass::MediaPlaybackWakeLock");
                wakeLock.setReferenceCounted(false);
            }
        } catch (Exception ignored) {
            wakeLock = null;
        }

        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                    : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wm.createWifiLock(mode, "EchoGlass::MediaPlaybackWifiLock");
                wifiLock.setReferenceCounted(false);
            }
        } catch (Exception ignored) {
            wifiLock = null;
        }
    }

    private void acquireLocks() {
        try {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(WAKELOCK_TIMEOUT_MS);
            }
        } catch (Exception ignored) {
            // Ignore
        }
        try {
            if (wifiLock != null && !wifiLock.isHeld()) {
                wifiLock.acquire();
            }
        } catch (Exception ignored) {
            // Ignore
        }
    }

    private void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
            // Ignore
        }
        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Exception ignored) {
            // Ignore
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || notificationManager == null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Music Playback",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Lock screen and notification music controls for EchoGlass");
        channel.setShowBadge(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.enableVibration(false);
        channel.setSound(null, null);
        notificationManager.createNotificationChannel(channel);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_STICKY;
        }

        // Forward hardware earphone/Bluetooth media button intents into MediaSessionCompat
        if (Intent.ACTION_MEDIA_BUTTON.equals(intent.getAction())) {
            MediaButtonReceiver.handleIntent(mediaSession, intent);
            return START_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            handleStop(true);
            return START_NOT_STICKY;
        }
        if (ACTION_STOP_SILENT.equals(action)) {
            handleStop(false);
            return START_NOT_STICKY;
        }
        if (ACTION_PLAY.equals(action)) {
            isPlaying = true;
            playingState = true;
            acquireLocks();
            updateSessionState();
            showNotification(true);
            EchoGlassBridge.dispatchCommandToWeb("play", -1);
            return START_STICKY;
        }
        if (ACTION_PAUSE.equals(action)) {
            isPlaying = false;
            playingState = false;
            releaseLocks();
            updateSessionState();
            showNotification(false);
            EchoGlassBridge.dispatchCommandToWeb("pause", -1);
            return START_STICKY;
        }
        if (ACTION_TOGGLE.equals(action)) {
            boolean nextPlaying = !isPlaying;
            isPlaying = nextPlaying;
            playingState = nextPlaying;
            if (nextPlaying) {
                acquireLocks();
            } else {
                releaseLocks();
            }
            updateSessionState();
            showNotification(nextPlaying);
            EchoGlassBridge.dispatchCommandToWeb(nextPlaying ? "play" : "pause", -1);
            return START_STICKY;
        }
        if (ACTION_NEXT.equals(action)) {
            EchoGlassBridge.dispatchCommandToWeb("next", -1);
            return START_STICKY;
        }
        if (ACTION_PREV.equals(action)) {
            EchoGlassBridge.dispatchCommandToWeb("prev", -1);
            return START_STICKY;
        }

        // Default: ACTION_UPDATE
        String newTitle = intent.getStringExtra(EXTRA_TITLE);
        String newArtist = intent.getStringExtra(EXTRA_ARTIST);
        String newThumb = intent.getStringExtra(EXTRA_THUMBNAIL);
        isPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, isPlaying);
        playingState = isPlaying;
        durationMs = intent.getLongExtra(EXTRA_DURATION_MS, durationMs);
        positionMs = intent.getLongExtra(EXTRA_POSITION_MS, positionMs);

        if (newTitle != null && !newTitle.isEmpty()) currentTitle = newTitle;
        if (newArtist != null) currentArtist = newArtist;

        String safeThumb = newThumb != null ? newThumb : "";
        boolean thumbChanged = !safeThumb.equals(currentThumbnailUrl);
        currentThumbnailUrl = safeThumb;

        if (thumbChanged) {
            cachedArtwork = null;
            cachedAccentColor = DEFAULT_COLOR;
        }

        if (isPlaying) {
            acquireLocks();
        } else {
            releaseLocks();
        }

        mediaSession.setActive(true);
        updateMetadata();
        updateSessionState();
        // Start foreground immediately before network artwork download to satisfy Android 14 rules
        showNotification(isPlaying);

        if (!currentThumbnailUrl.isEmpty() && !currentThumbnailUrl.equals(lastRequestedArtUrl)) {
            fetchArtworkAsync(currentThumbnailUrl);
        }

        return START_STICKY;
    }

    private void fetchArtworkAsync(final String urlStr) {
        lastRequestedArtUrl = urlStr;
        artExecutor.execute(() -> {
            Bitmap loaded = loadBitmap(urlStr);
            if (loaded == null) return;
            if (!urlStr.equals(currentThumbnailUrl)) return;

            int color = extractGlassyColor(loaded);
            cachedArtwork = loaded;
            cachedAccentColor = color;

            updateMetadata();
            if (running && notificationManager != null) {
                try {
                    notificationManager.notify(NOTIFICATION_ID, buildNotification(isPlaying));
                } catch (Exception ignored) {
                    // Ignore
                }
            }
        });
    }

    private Bitmap loadBitmap(String urlStr) {
        if (urlStr == null || urlStr.isEmpty()) return null;
        try {
            if (urlStr.startsWith("data:image")) {
                int comma = urlStr.indexOf(',');
                if (comma > 0) {
                    byte[] bytes = Base64.decode(urlStr.substring(comma + 1), Base64.DEFAULT);
                    return decodeDownsampled(bytes);
                }
                return null;
            }
            if (!urlStr.startsWith("https://") && !urlStr.startsWith("http://")) {
                return null;
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setInstanceFollowRedirects(true);
            conn.setDoInput(true);
            conn.connect();
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) {
                conn.disconnect();
                return null;
            }
            InputStream stream = conn.getInputStream();
            Bitmap bmp = BitmapFactory.decodeStream(stream);
            stream.close();
            conn.disconnect();
            return scaleDown(bmp, 512);
        } catch (Exception ignored) {
            return null;
        }
    }

    private Bitmap decodeDownsampled(byte[] data) {
        Bitmap bmp = BitmapFactory.decodeByteArray(data, 0, data.length);
        return scaleDown(bmp, 512);
    }

    private Bitmap scaleDown(Bitmap src, int maxDim) {
        if (src == null) return null;
        int w = src.getWidth();
        int h = src.getHeight();
        if (w <= maxDim && h <= maxDim) return src;
        float ratio = Math.min((float) maxDim / w, (float) maxDim / h);
        return Bitmap.createScaledBitmap(
            src,
            Math.max(1, Math.round(w * ratio)),
            Math.max(1, Math.round(h * ratio)),
            true
        );
    }

    private int extractGlassyColor(Bitmap bitmap) {
        try {
            Palette palette = Palette.from(bitmap).generate();
            int raw = palette.getDarkVibrantColor(
                palette.getVibrantColor(
                    palette.getDominantColor(DEFAULT_COLOR)
                )
            );
            // Gently darken bright colors so white notification text and controls stay crisp
            return ColorUtils.blendARGB(raw, Color.BLACK, 0.28f);
        } catch (Exception ignored) {
            return DEFAULT_COLOR;
        }
    }

    private void updateMetadata() {
        if (mediaSession == null) return;
        Bitmap art = cachedArtwork != null ? cachedArtwork : defaultArtwork;
        MediaMetadataCompat.Builder builder = new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentArtist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, "EchoGlass")
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, durationMs);
        if (art != null) {
            builder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, art);
            builder.putBitmap(MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON, art);
        }
        mediaSession.setMetadata(builder.build());
    }

    private void updateSessionState() {
        if (mediaSession == null) return;
        long actions = PlaybackStateCompat.ACTION_PLAY
            | PlaybackStateCompat.ACTION_PAUSE
            | PlaybackStateCompat.ACTION_PLAY_PAUSE
            | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
            | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
            | PlaybackStateCompat.ACTION_STOP
            | PlaybackStateCompat.ACTION_SEEK_TO;
        int state = isPlaying ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED;
        PlaybackStateCompat playbackState = new PlaybackStateCompat.Builder()
            .setActions(actions)
            .setState(state, Math.max(0L, positionMs), isPlaying ? 1.0f : 0.0f)
            .build();
        mediaSession.setPlaybackState(playbackState);
    }

    private PendingIntent serviceActionIntent(String action, int requestCode) {
        Intent intent = new Intent(this, MediaPlaybackService.class);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getService(this, requestCode, intent, flags);
    }

    private PendingIntent openAppIntent() {
        Intent launch = new Intent(this, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(this, 100, launch, flags);
    }

    private Notification buildNotification(boolean playing) {
        Bitmap art = cachedArtwork != null ? cachedArtwork : defaultArtwork;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notif_music)
            .setContentTitle(currentTitle)
            .setContentText(currentArtist.isEmpty() ? "EchoGlass" : currentArtist)
            .setSubText("EchoGlass")
            .setLargeIcon(art)
            .setContentIntent(openAppIntent())
            .setDeleteIntent(serviceActionIntent(ACTION_STOP, 505))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setColorized(true)
            .setColor(cachedAccentColor)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setOngoing(playing)
            .addAction(
                new NotificationCompat.Action(
                    R.drawable.ic_notif_prev,
                    "Previous",
                    serviceActionIntent(ACTION_PREV, 501)
                )
            )
            .addAction(
                new NotificationCompat.Action(
                    playing ? R.drawable.ic_notif_pause : R.drawable.ic_notif_play,
                    playing ? "Pause" : "Play",
                    serviceActionIntent(ACTION_TOGGLE, 502)
                )
            )
            .addAction(
                new NotificationCompat.Action(
                    R.drawable.ic_notif_next,
                    "Next",
                    serviceActionIntent(ACTION_NEXT, 503)
                )
            )
            .addAction(
                new NotificationCompat.Action(
                    R.drawable.ic_notif_close,
                    "Close",
                    serviceActionIntent(ACTION_STOP, 504)
                )
            )
            .setStyle(
                new MediaStyle()
                    .setMediaSession(mediaSession.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2)
            );

        return builder.build();
    }

    private void showNotification(boolean playing) {
        Notification notification = buildNotification(playing);
        try {
            if (playing) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                    );
                } else {
                    startForeground(NOTIFICATION_ID, notification);
                }
            } else {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_DETACH);
                } else {
                    stopForeground(false);
                }
                if (notificationManager != null) {
                    notificationManager.notify(NOTIFICATION_ID, notification);
                }
            }
        } catch (Exception ignored) {
            if (notificationManager != null) {
                try {
                    notificationManager.notify(NOTIFICATION_ID, notification);
                } catch (Exception ignored2) {
                    // Ignore
                }
            }
        }
    }

    private void handleStop(boolean notifyWeb) {
        isPlaying = false;
        playingState = false;
        releaseLocks();
        if (notifyWeb) {
            EchoGlassBridge.dispatchCommandToWeb("pause", -1);
        }
        if (mediaSession != null) {
            mediaSession.setActive(false);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        // Stop cleanly if paused and user swipes the app away; keep alive if actively playing
        if (!isPlaying) {
            handleStop(false);
        }
        super.onTaskRemoved(rootIntent);
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        running = false;
        playingState = false;
        releaseLocks();
        artExecutor.shutdownNow();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        super.onDestroy();
    }
}
