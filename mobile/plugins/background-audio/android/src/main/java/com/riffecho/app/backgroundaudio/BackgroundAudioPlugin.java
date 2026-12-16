package com.riffecho.app.backgroundaudio;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;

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
 */
@CapacitorPlugin(name = "BackgroundAudio")
public class BackgroundAudioPlugin extends Plugin {
    private static final int NOTIFICATION_PERMISSION_REQUEST = 4110;
    private BroadcastReceiver stopReceiver;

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
        String title = call.getString("title", "RiffEcho");
        Intent intent = new Intent(getContext(), BackgroundAudioService.class)
                .setAction(BackgroundAudioService.ACTION_START)
                .putExtra(
                        BackgroundAudioService.EXTRA_TITLE,
                        title == null || title.isEmpty() ? "RiffEcho" : title);
        try {
            ContextCompat.startForegroundService(getContext(), intent);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Could not start background audio", error);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try {
            getContext().stopService(
                    new Intent(getContext(), BackgroundAudioService.class));
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Could not stop background audio", error);
        }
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
