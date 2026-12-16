package com.riffecho.app.backgroundaudio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Foreground mediaPlayback service for the opt-in Xem background audio
 * setting (mobile spec §8.8). The audio itself stays in the YouTube IFrame
 * inside the bridge WebView; this service keeps the process alive, holds a
 * partial wake lock while the screen is locked, and posts the ongoing
 * notification with "Mở ứng dụng"/"Dừng" actions. "Dừng" stops the service
 * and broadcasts ACTION_STOPPED so the plugin can pause the player.
 */
public class BackgroundAudioService extends Service {
    public static final String ACTION_START =
            "com.riffecho.app.backgroundaudio.START";
    public static final String ACTION_STOP =
            "com.riffecho.app.backgroundaudio.STOP";
    public static final String ACTION_STOPPED =
            "com.riffecho.app.backgroundaudio.STOPPED";
    public static final String EXTRA_TITLE = "title";

    private static final String CHANNEL_ID = "riffecho_background_audio";
    private static final int NOTIFICATION_ID = 4101;
    private static final int OPEN_REQUEST_CODE = 4102;
    private static final int STOP_REQUEST_CODE = 4103;

    private PowerManager.WakeLock wakeLock;
    private static volatile boolean active = false;
    private static final List<Runnable> activeChangedListeners =
            new CopyOnWriteArrayList<>();

    /** True while the mediaPlayback foreground service is running. */
    public static boolean isActive() {
        return active;
    }

    /** Register a main-thread callback for service active state changes. */
    public static void addActiveChangedListener(Runnable listener) {
        if (listener != null && !activeChangedListeners.contains(listener)) {
            activeChangedListeners.add(listener);
        }
    }

    /** Unregister a callback registered with addActiveChangedListener. */
    public static void removeActiveChangedListener(Runnable listener) {
        if (listener != null) activeChangedListeners.remove(listener);
    }

    private static void setActive(boolean next) {
        boolean changed = active != next;
        active = next;
        if (!changed) return;
        for (Runnable listener : activeChangedListeners) {
            listener.run();
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopPlaybackFromNotification();
            return START_NOT_STICKY;
        }
        if (ACTION_START.equals(action) || action == null) {
            String title = intent == null ? null : intent.getStringExtra(EXTRA_TITLE);
            startForegroundWithNotification(
                    title == null || title.isEmpty() ? "RiffEcho" : title);
            acquireWakeLock();
            return START_NOT_STICKY;
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        setActive(false);
        releaseWakeLock();
        stopForegroundCompat();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void stopPlaybackFromNotification() {
        setActive(false);
        stopForegroundCompat();
        sendBroadcast(new Intent(ACTION_STOPPED).setPackage(getPackageName()));
        stopSelf();
    }

    private void startForegroundWithNotification(String title) {
        // Resolve the launcher activity by package so this plugin library
        // does not compile against the app module's MainActivity class.
        Intent openIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (openIntent == null) {
            openIntent = new Intent(Intent.ACTION_MAIN)
                    .addCategory(Intent.CATEGORY_LAUNCHER)
                    .setPackage(getPackageName());
        }
        openIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
                this,
                OPEN_REQUEST_CODE,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent stopIntent = new Intent(this, BackgroundAudioService.class)
                .setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(
                this,
                STOP_REQUEST_CODE,
                stopIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title)
                .setContentText("Đang phát trong nền")
                .setContentIntent(openPending)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setShowWhen(false)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
                .addAction(0, "Mở ứng dụng", openPending)
                .addAction(0, "Dừng", stopPending)
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        setActive(true);
    }

    private void createNotificationChannel() {
        NotificationManager manager =
                (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Phát nền",
                NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Thông báo khi video tiếp tục phát trong nền");
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }

    private void acquireWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) return;
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        if (power == null) return;
        wakeLock = power.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "riffecho:background-audio");
        wakeLock.setReferenceCounted(false);
        wakeLock.acquire();
    }

    private void releaseWakeLock() {
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
        wakeLock = null;
    }

    private void stopForegroundCompat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
    }
}
