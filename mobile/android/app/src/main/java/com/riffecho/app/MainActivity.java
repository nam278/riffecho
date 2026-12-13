package com.riffecho.app;

import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import com.getcapacitor.BridgeActivity;

import java.util.Locale;

public class MainActivity extends BridgeActivity {

    /** Last injected `--safe-area-inset-*` values, to avoid JS spam per dispatch. */
    private String lastInjectedInsets = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Bind the loopback origin before the bridge loads server.url.
        LocalServer.start(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        drawBehindSystemBars();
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
        // The first dispatch can race the about:blank page (injected
        // vars would be lost on navigation); re-dispatch once the
        // loopback page has committed. Value-identical re-injections
        // are skipped by the cache in injectSafeAreaInsets.
        decor.postDelayed(decor::requestApplyInsets, 700);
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
