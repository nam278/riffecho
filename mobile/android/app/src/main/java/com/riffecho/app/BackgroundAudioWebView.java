package com.riffecho.app;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;

import com.getcapacitor.CapacitorWebView;
import com.riffecho.app.backgroundaudio.BackgroundAudioService;

/**
 * WebView that keeps Chromium's page visibility "visible" while the opt-in
 * Xem background-audio foreground service is active (mobile spec §8.8).
 *
 * <p>When the Activity goes to the background, Android dispatches
 * {@code windowVisibility=GONE} through the view tree; Chromium's
 * {@code AwContents} forwards that to WebContents visibility, which pauses
 * any HTML {@code <video>} (the YouTube IFrame's media element) and fires
 * {@code visibilitychange} so YouTube's own player also pauses. Suppressing
 * the hidden window visibility while the service is active keeps the page
 * visible, so both the WebView media element and the YouTube player keep
 * playing. When the service is not active (setting off, pause/end,
 * Luyện/Nghe chép, notification "Dừng") the normal hidden state is applied.
 */
public class BackgroundAudioWebView extends CapacitorWebView {

    private int realWindowVisibility = View.VISIBLE;
    private boolean listeningForService = false;
    private final Runnable serviceActiveChanged = this::syncVisibility;

    public BackgroundAudioWebView(Context context) {
        super(context, null);
    }

    public BackgroundAudioWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    private static int effectiveVisibility(int visibility) {
        if (visibility != View.VISIBLE && BackgroundAudioService.isActive()) {
            return View.VISIBLE;
        }
        return visibility;
    }

    @Override
    public void dispatchWindowVisibilityChanged(int visibility) {
        realWindowVisibility = visibility;
        super.dispatchWindowVisibilityChanged(effectiveVisibility(visibility));
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(effectiveVisibility(visibility));
    }

    private void syncVisibility() {
        // The service can start/stop while the Activity is already hidden.
        // Apply the effective window visibility again so Chromium follows
        // the service state instead of staying stale.
        super.onWindowVisibilityChanged(effectiveVisibility(realWindowVisibility));
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        if (!listeningForService) {
            listeningForService = true;
            BackgroundAudioService.addActiveChangedListener(serviceActiveChanged);
        }
    }

    @Override
    protected void onDetachedFromWindow() {
        if (listeningForService) {
            listeningForService = false;
            BackgroundAudioService.removeActiveChangedListener(serviceActiveChanged);
        }
        super.onDetachedFromWindow();
    }
}
