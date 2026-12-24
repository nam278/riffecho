package com.riffecho.app.backgroundaudio;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opt-in Xem background audio (mobile spec §8.8). JS calls `start` only
 * while Xem is playing with the setting on; the service keeps the WebView
 * process + CPU alive under a mediaPlayback foreground notification.
 * `stop` stops it on pause/end/mode change/leaving the Player/unmount.
 * The notification's "Dừng" action stops the service and broadcasts back
 * so `stopRequested` pauses the YouTube adapter.
 *
 * `setDeadline` keeps Hẹn giờ tắt on the app's clock: it rings `deadline`,
 * and unanswered and out of sight it stops the service, which lets the page
 * go hidden. `hold` has nothing to do here: the service's wake lock holds.
 */
@CapacitorPlugin(name = "BackgroundAudio")
public class BackgroundAudioPlugin extends Plugin {
    private static final int NOTIFICATION_PERMISSION_REQUEST = 4110;
    /** The page waits 15 s at most for a sentence's end. */
    private static final long DEADLINE_GRACE_MS = 20_000;
    private BroadcastReceiver stopReceiver;
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean visible = true;
    private final Runnable stopUnseen = () -> {
        if (visible) return;
        BackgroundAudioService.requestStop(getContext());
    };
    private final Runnable ring = () -> {
        notifyListeners("deadline", new JSObject());
        main.postDelayed(stopUnseen, DEADLINE_GRACE_MS);
    };

    private void cancelDeadline() {
        main.removeCallbacks(ring);
        main.removeCallbacks(stopUnseen);
    }

    @Override
    protected void handleOnStart() {
        super.handleOnStart();
        visible = true;
    }

    @Override
    protected void handleOnStop() {
        visible = false;
        super.handleOnStop();
    }

    @Override
    public void load() {
        stopReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent != null
                        && BackgroundAudioService.ACTION_STOPPED.equals(intent.getAction())) {
                    notifyListeners("stopRequested", new JSObject());
                }
            }
        };
        IntentFilter filter = new IntentFilter(BackgroundAudioService.ACTION_STOPPED);
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(stopReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            context.registerReceiver(stopReceiver, filter);
        }
    }

    @Override
    protected void handleOnDestroy() {
        cancelDeadline();
        if (stopReceiver != null) {
            try {
                getContext().unregisterReceiver(stopReceiver);
            } catch (IllegalArgumentException ignored) {
                // Already unregistered with the context.
            }
            stopReceiver = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void start(PluginCall call) {
        String asked = call.getString("title", "RiffEcho");
        String title = asked == null || asked.isEmpty() ? "RiffEcho" : asked;
        if (BackgroundAudioService.rename(getContext(), title)) {
            call.resolve();
            return;
        }
        Intent intent = new Intent(getContext(), BackgroundAudioService.class)
                .setAction(BackgroundAudioService.ACTION_START)
                .putExtra(BackgroundAudioService.EXTRA_TITLE, title);
        try {
            BackgroundAudioService.requestStart(getContext(), intent);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Could not start background audio", error);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            BackgroundAudioService.requestStop(getContext());
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Could not stop background audio", error);
        }
    }

    @PluginMethod
    public void hold(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void setDeadline(PluginCall call) {
        // Epoch milliseconds arrive as a long, which getDouble turns down.
        long at = call.getData().optLong("at", 0);
        if (at <= 0) {
            call.reject("at is required");
            return;
        }
        cancelDeadline();
        // Uptime stands still in deep sleep; the service's wake lock is held
        // while anything plays.
        main.postDelayed(ring, Math.max(0, at - System.currentTimeMillis()));
        call.resolve();
    }

    @PluginMethod
    public void clearDeadline(PluginCall call) {
        cancelDeadline();
        call.resolve();
    }

    /**
     * Requests POST_NOTIFICATIONS on Android 13+ from the setting-toggle
     * tap. Resolves the permission state observed before launching the
     * system prompt, not the user's eventual answer (JS never gates on
     * this value): a first request resolves {@code granted=false} while
     * the dialog is still open; a later toggle sees the stored decision.
     */
    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }
        boolean granted = ContextCompat.checkSelfPermission(
                        getContext(), Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        if (!granted && getActivity() != null) {
            ActivityCompat.requestPermissions(
                    getActivity(),
                    new String[] {Manifest.permission.POST_NOTIFICATIONS},
                    NOTIFICATION_PERMISSION_REQUEST);
        }
        JSObject result = new JSObject();
        result.put("granted", granted);
        call.resolve(result);
    }
}
