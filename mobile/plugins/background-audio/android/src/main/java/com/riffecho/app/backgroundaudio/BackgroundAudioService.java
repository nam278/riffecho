package com.riffecho.app.backgroundaudio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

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
    // The three below are read and written under the class lock.
    /** startForeground has run and no stop was asked: a title may change. */
    private static boolean foreground = false;
    /** Starts asked whose startForeground has yet to run. */
    private static int pendingStarts = 0;
    /** A stop came in while starting: it waits for startForeground. */
    private static boolean stopAsked = false;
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

    /**
     * Renames a running service's notification. A second
     * startForegroundService is not needed, and could not be answered if a
     * stop followed at once. False when there is nothing to rename.
     */
    static synchronized boolean rename(Context context, String title) {
        if (!foreground) return false;
        NotificationManager manager = (NotificationManager)
                context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.notify(NOTIFICATION_ID, buildNotification(context, title));
        }
        return true;
    }

    static synchronized void requestStart(Context context, Intent intent) {
        ContextCompat.startForegroundService(context, intent);
        pendingStarts += 1;
        stopAsked = false;
    }

    /**
     * Stopping a service that has not called startForeground yet crashes
     * the app ("did not then call startForeground"): it then stops itself
     * right after that call.
     */
    static synchronized void requestStop(Context context) {
        foreground = false;
        if (pendingStarts > 0) {
            stopAsked = true;
            return;
        }
        context.stopService(new Intent(context, BackgroundAudioService.class));
    }

    /** After startForeground: true when a stop is owed. */
    private static synchronized boolean started() {
        pendingStarts = Math.max(0, pendingStarts - 1);
        foreground = !stopAsked;
        boolean stop = stopAsked;
        if (pendingStarts == 0) stopAsked = false;
        return stop;
    }

    private static synchronized void ended() {
        foreground = false;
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
            if (started()) {
                stopForegroundCompat();
                stopSelf(startId);
                return START_NOT_STICKY;
            }
            setActive(true);
            acquireWakeLock();
            return START_NOT_STICKY;
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        ended();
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
        ended();
        setActive(false);
        stopForegroundCompat();
        sendBroadcast(new Intent(ACTION_STOPPED).setPackage(getPackageName()));
        stopSelf();
    }

    private static Notification buildNotification(Context context, String title) {
        // Resolve the launcher activity by package so this plugin library
        // does not compile against the app module's MainActivity class.
        Intent openIntent = context.getPackageManager()
                .getLaunchIntentForPackage(context.getPackageName());
        if (openIntent == null) {
            openIntent = new Intent(Intent.ACTION_MAIN)
                    .addCategory(Intent.CATEGORY_LAUNCHER)
                    .setPackage(context.getPackageName());
        }
        openIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
                context,
                OPEN_REQUEST_CODE,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent stopIntent = new Intent(context, BackgroundAudioService.class)
                .setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(
                context,
                STOP_REQUEST_CODE,
                stopIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        return new NotificationCompat.Builder(context, CHANNEL_ID)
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
    }

    private void startForegroundWithNotification(String title) {
        Notification notification = buildNotification(this, title);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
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
