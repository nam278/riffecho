package com.riffecho.app;

import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.core.view.ViewCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Bind the loopback origin before the bridge loads server.url.
        LocalServer.start(this);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        drawBehindSystemBars();
    }

    /**
     * The app owns safe-area insets in CSS (body padding from
     * {@code env(safe-area-inset-*)}, same as iOS WKWebView), so the
     * WebView must draw edge-to-edge behind both system bars: bars stay
     * transparent and the app background/skins show through instead of
     * the window-white template bars (owner feedback 2026-12-13).
     * {@code adjustMarginsForEdgeToEdge: 'never'} covers the bottom bar;
     * the top inset is additionally released here because the bridge
     * still pads the status-bar side.
     */
    private void drawBehindSystemBars() {
        getWindow().setDecorFitsSystemWindows(false);
        View decor = getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(decor, (view, insets) -> insets);
        WebView webView = getBridge().getWebView();
        webView.setPadding(0, 0, 0, 0);
        ViewCompat.setOnApplyWindowInsetsListener(webView, (view, insets) -> insets);
        decor.requestApplyInsets();
    }
}
