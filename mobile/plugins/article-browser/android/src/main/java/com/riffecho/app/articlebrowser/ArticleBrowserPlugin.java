package com.riffecho.app.articlebrowser;

import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

/**
 * Second native WebView for the Trình duyệt dịch article host
 * (#218, mobile spec §6.10). The bridge WebView is NEVER navigated
 * to an article URL: this view is created lazily by {@code open},
 * sized into the React host container's frame (CSS px converted by
 * display density), and layered above the bridge view while the
 * React header stays visible. {@code setVisible(false)} only flips
 * {@code INVISIBLE} — the view stays in the hierarchy so page state
 * and scroll survive a lookup-sheet round-trip; only {@code close}
 * removes and destroys it. Injected page scripts (pure TS builders
 * in {@code mobile/src/state/article-inject.ts}) arrive via
 * {@code evaluate} and post back through the {@code riffechoArticle}
 * JavaScript interface.
 */
@CapacitorPlugin(name = "ArticleBrowser")
public class ArticleBrowserPlugin extends Plugin {

    private WebView webView;
    private String lastOpenedUrl = "";

    // MARK: - Frame helpers

    private float density() {
        return getContext().getResources().getDisplayMetrics().density;
    }

    private void applyFrame(JSObject frame) {
        if (webView == null || frame == null) {
            return;
        }
        float scale = density();
        int width = Math.round((float) frame.optDouble("width", 0) * scale);
        int height = Math.round((float) frame.optDouble("height", 0) * scale);
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(width, height);
        webView.setLayoutParams(params);
        webView.setX((float) frame.optDouble("x", 0) * scale);
        webView.setY((float) frame.optDouble("y", 0) * scale);
    }

    private void notifyCanGoBack(WebView view) {
        JSObject data = new JSObject();
        data.put("canGoBack", view.canGoBack());
        notifyListeners("canGoBackChanged", data);
    }

    private void notifyPageLoaded(WebView view, String url) {
        JSObject data = new JSObject();
        data.put("url", url);
        data.put("title", view.getTitle() != null ? view.getTitle() : "");
        notifyListeners("pageLoaded", data);
        notifyListeners("urlChanged", data);
        notifyCanGoBack(view);
    }

    // MARK: - WebView lifecycle

    private WebView ensureWebView() {
        if (webView != null) {
            return webView;
        }
        WebView created = new WebView(getContext());
        created.getSettings().setJavaScriptEnabled(true);
        created.getSettings().setDomStorageEnabled(true);
        created.getSettings().setSupportMultipleWindows(true);
        created.addJavascriptInterface(new ArticleBridge(), "riffechoArticle");
        created.setWebViewClient(
            new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String url) {
                    notifyPageLoaded(view, url);
                }

                @Override
                public void onReceivedError(
                    WebView view, WebResourceRequest request, WebResourceError error
                ) {
                    if (request.isForMainFrame()) {
                        JSObject data = new JSObject();
                        data.put(
                            "url",
                            request.getUrl() != null ? request.getUrl().toString() : "");
                        data.put(
                            "error",
                            error.getDescription() != null
                                ? error.getDescription().toString()
                                : "load failed");
                        notifyListeners("loadFailed", data);
                        notifyCanGoBack(view);
                    }
                }
            });
        created.setWebChromeClient(
            new WebChromeClient() {
                @Override
                public boolean onCreateWindow(
                    WebView view, boolean isDialog, boolean isUserGesture,
                    android.os.Message resultMsg
                ) {
                    // target=_blank links navigate this WebView.
                    WebView.WebViewTransport transport =
                        (WebView.WebViewTransport) resultMsg.obj;
                    transport.setWebView(created);
                    resultMsg.sendToTarget();
                    return true;
                }
            });
        ViewGroup parent = (ViewGroup) getBridge().getWebView().getParent();
        parent.addView(created);
        webView = created;
        return created;
    }

    /** Page -> plugin bridge (injected scripts post JSON messages). */
    private class ArticleBridge {
        @JavascriptInterface
        public void postMessage(String raw) {
            try {
                JSONObject message = new JSONObject(raw);
                String type = message.optString("type");
                if ("wordTap".equals(type)) {
                    JSObject data = new JSObject();
                    data.put("word", message.optString("word"));
                    getActivity().runOnUiThread(() -> notifyListeners("wordTap", data));
                } else if ("paragraphs".equals(type)) {
                    JSObject data = new JSObject();
                    data.put(
                        "paragraphs",
                        new JSArray(message.optJSONArray("paragraphs").toString()));
                    getActivity().runOnUiThread(() -> notifyListeners("paragraphs", data));
                }
            } catch (Exception ignored) {
                // Malformed page message: drop it.
            }
        }
    }

    // MARK: - Plugin methods

    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url");
        JSObject frame = call.getObject("frame");
        if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) {
            call.reject("A valid http(s) url is required");
            return;
        }
        if (frame == null) {
            call.reject("A frame {x,y,width,height} is required");
            return;
        }
        getActivity().runOnUiThread(
            () -> {
                WebView view = ensureWebView();
                applyFrame(frame);
                view.setVisibility(View.VISIBLE);
                if (!url.equals(lastOpenedUrl) || view.getUrl() == null) {
                    lastOpenedUrl = url;
                    view.loadUrl(url);
                }
                JSObject result = new JSObject();
                result.put("canGoBack", view.canGoBack());
                call.resolve(result);
            });
    }

    @PluginMethod
    public void close(PluginCall call) {
        getActivity().runOnUiThread(
            () -> {
                if (webView != null) {
                    webView.stopLoading();
                    webView.loadUrl("about:blank");
                    webView.removeJavascriptInterface("riffechoArticle");
                    ViewGroup parent = (ViewGroup) webView.getParent();
                    if (parent != null) {
                        parent.removeView(webView);
                    }
                    webView.destroy();
                    webView = null;
                    lastOpenedUrl = "";
                }
                call.resolve();
            });
    }

    @PluginMethod
    public void goBack(PluginCall call) {
        getActivity().runOnUiThread(
            () -> {
                JSObject result = new JSObject();
                boolean canGoBack = webView != null && webView.canGoBack();
                if (canGoBack) {
                    webView.goBack();
                }
                result.put("canGoBack", canGoBack);
                call.resolve(result);
            });
    }

    @PluginMethod
    public void resize(PluginCall call) {
        JSObject frame = call.getObject("frame");
        if (frame == null) {
            call.reject("A frame {x,y,width,height} is required");
            return;
        }
        getActivity().runOnUiThread(
            () -> {
                applyFrame(frame);
                call.resolve();
            });
    }

    @PluginMethod
    public void setVisible(PluginCall call) {
        Boolean visible = call.getBoolean("visible");
        boolean show = visible == null || visible;
        getActivity().runOnUiThread(
            () -> {
                // Hide only: the view stays in the hierarchy so the
                // page (state + scroll) survives the sheet round-trip.
                if (webView != null) {
                    webView.setVisibility(show ? View.VISIBLE : View.INVISIBLE);
                }
                call.resolve();
            });
    }

    @PluginMethod
    public void evaluate(PluginCall call) {
        String script = call.getString("script");
        if (script == null) {
            call.reject("A script string is required");
            return;
        }
        getActivity().runOnUiThread(
            () -> {
                if (webView == null) {
                    call.resolve();
                    return;
                }
                webView.evaluateJavascript(
                    script,
                    result -> call.resolve());
            });
    }

    @PluginMethod
    public void openSystemBrowser(PluginCall call) {
        String url = call.getString("url");
        if (url == null) {
            call.reject("A valid url is required");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("No external browser available");
        }
    }
}
