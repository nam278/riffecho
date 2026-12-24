package com.riffecho.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;

/**
 * The Android half of the app-local `AppAppearance` plugin: tells the page
 * when the system splash is gone. Setting a style is iOS only.
 */
@CapacitorPlugin(name = "AppAppearance")
public class AppAppearancePlugin extends Plugin {

    private final List<PluginCall> waiting = new ArrayList<>();
    private boolean uncovered;

    /** The system splash is gone, and what it does to the system bars is done. On the main thread. */
    void setUncovered() {
        uncovered = true;
        for (PluginCall call : waiting) {
            call.resolve();
        }
        waiting.clear();
    }

    /** Answers once nothing native covers the page. */
    @PluginMethod
    public void whenUncovered(PluginCall call) {
        getBridge().executeOnMainThread(() -> {
            if (uncovered) {
                call.resolve();
            } else {
                waiting.add(call);
            }
        });
    }
}
