package com.riffecho.app;

import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapacitorWebView;

import java.util.Locale;

public class MainActivity extends BridgeActivity {

    /** Last injected `--safe-area-inset-*` values, to avoid JS spam per dispatch. */
    private String lastInjectedInsets = "";

    /**
     * Swaps the XML-inflated CapacitorWebView for the window-visibility-aware
     * subclass before Bridge.Builder resolves {@code R.id.webview}. The
     * background-audio foreground service keeps the page visible while it
     * runs so Android WebView does not pause the YouTube {@code <video>}
     * when the Activity goes to the background (mobile spec §8.8).
     */
    @Override
    protected void load() {
        replaceWithBackgroundAudioWebView();
        super.load();
    }

    private void replaceWithBackgroundAudioWebView() {
        View content = findViewById(android.R.id.content);
        if (!(content instanceof ViewGroup)) return;
        CapacitorWebView current = findCapacitorWebView(content);
        if (current == null || current instanceof BackgroundAudioWebView) return;
        ViewParent parent = current.getParent();
        if (!(parent instanceof ViewGroup group)) return;

        BackgroundAudioWebView replacement = new BackgroundAudioWebView(this);
        replacement.setId(current.getId());
        replacement.setLayoutParams(current.getLayoutParams());
        int index = group.indexOfChild(current);
        group.removeView(current);
        group.addView(replacement, index);
        current.destroy();
    }

    private static CapacitorWebView findCapacitorWebView(View view) {
        if (view instanceof CapacitorWebView webView) return webView;
        if (view instanceof ViewGroup group) {
            for (int index = 0; index < group.getChildCount(); index++) {
                CapacitorWebView found = findCapacitorWebView(group.getChildAt(index));
                if (found != null) return found;
            }
        }
        return null;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Bind the loopback origin before the bridge loads server.url.
        LocalServer.start(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        drawBehindSystemBars();
        handleBack();
    }

    /**
     * Android back (button and edge gesture from either side): the web app
     * closes its top open layer (sheet/dialog/fullscreen/WebView history),
     * pops a pushed route, or returns to the previously visited tab, and
     * answers true. When nothing is left, the press goes on to the system
     * default (leave the app), as VMS mobile does. Capacitor's App plugin
     * back handler stays off in capacitor.config.ts so this is the only
     * dispatcher.
     */
    private void handleBack() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                OnBackPressedCallback callback = this;
                getBridge().getWebView().evaluateJavascript(
                        "!!window.__riffBack && window.__riffBack()",
                        handled -> {
                            if ("true".equals(handled)) {
                                return;
                            }
                            // Step aside for this press only, then listen again.
                            callback.setEnabled(false);
                            getOnBackPressedDispatcher().onBackPressed();
                            callback.setEnabled(true);
                        });
            }
        });
    }

    /**
     * The app owns safe-area insets in CSS (body padding, same as iOS
     * WKWebView), so the WebView must draw edge-to-edge behind both
     * system bars: bars stay transparent and the app background/skins
     * show through instead of the window-white template bars (owner
     * feedback 2026-12-13).
     *
     * <p>Insets pass through unconsumed, and the real values — system
     * bars plus display cutout, per side — are injected as the
     * {@code --safe-area-inset-*} CSS variables the stylesheet maxes
     * with {@code env()}. Injection is needed because Android WebView
     * {@code env(safe-area-inset-*)} does not cover the full status
     * bar + punch-hole camera (28px floor still sat under the Pixel
     * cutout: 142px ≈ 55 CSS px), and Capacitor's own SystemBars CSS
     * injection only runs on WebView ≥ 140 while its listener would
     * be replaced by this one anyway. The stylesheet keeps
     * {@code insetsHandling: 'css'} configured so the framework path
     * stays correct if this override is ever removed.
     */
    private void drawBehindSystemBars() {
        getWindow().setDecorFitsSystemWindows(false);
        View decor = getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decor, (view, insets) -> {
            injectSafeAreaInsets(insets);
            return insets;
        });
        WebView webView = getBridge().getWebView();
        webView.setPadding(0, 0, 0, 0);
        decor.requestApplyInsets();
        // The first dispatch can race the about:blank page: vars set
        // there are wiped by the navigation to the loopback page, and
        // the dedupe cache in injectSafeAreaInsets would then skip
        // every later identical dispatch — leaving the real page with
        // no vars at all (verified on device 2026-12-14: all four
        // --safe-area-inset-* read empty, bottom sheet/tab pill stuck
        // to the gesture bar). So the delayed re-dispatches clear the
        // cache first, forcing a fresh injection once the real page
        // has committed (700ms covers the normal load; 3000ms covers
        // a slow cold start — re-setting identical vars is harmless).
        decor.postDelayed(
                () -> {
                    lastInjectedInsets = "";
                    decor.requestApplyInsets();
                },
                700);
        decor.postDelayed(
                () -> {
                    lastInjectedInsets = "";
                    decor.requestApplyInsets();
                },
                3000);
    }

    private void injectSafeAreaInsets(WindowInsetsCompat insets) {
        Insets bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
        float density = getResources().getDisplayMetrics().density;
        String values = toCssPixels(bars.left, density) + ","
                + toCssPixels(bars.top, density) + ","
                + toCssPixels(bars.right, density) + ","
                + toCssPixels(bars.bottom, density);
        if (values.equals(lastInjectedInsets)) {
            return;
        }
        lastInjectedInsets = values;
        try {
            WebView webView = getBridge() == null ? null : getBridge().getWebView();
            if (webView == null) {
                lastInjectedInsets = "";
                return;
            }
            String script = String.format(
                    Locale.US,
                    """
                    try {
                      var r = document.documentElement.style;
                      r.setProperty("--safe-area-inset-left", "%dpx");
                      r.setProperty("--safe-area-inset-top", "%dpx");
                      r.setProperty("--safe-area-inset-right", "%dpx");
                      r.setProperty("--safe-area-inset-bottom", "%dpx");
                    } catch (e) {}
                    """,
                    toCssPixels(bars.left, density),
                    toCssPixels(bars.top, density),
                    toCssPixels(bars.right, density),
                    toCssPixels(bars.bottom, density));
            webView.evaluateJavascript(script, null);
        } catch (RuntimeException ignored) {
            // Bridge/WebView not ready yet; the next dispatch retries.
            lastInjectedInsets = "";
        }
    }

    /** Physical px → CSS px, rounding up like Chromium's env() values. */
    private static int toCssPixels(int insetPx, float density) {
        return (int) Math.ceil(insetPx / density);
    }
}
