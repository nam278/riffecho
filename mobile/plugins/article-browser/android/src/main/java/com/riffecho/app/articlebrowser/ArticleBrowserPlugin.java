package com.riffecho.app.articlebrowser;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.net.Uri;
import android.util.Base64;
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

import java.io.ByteArrayOutputStream;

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
    private FrameLayout container;
    private String lastOpenedUrl = "";

    // MARK: - Frame helpers

    private float density() {
        return getContext().getResources().getDisplayMetrics().density;
    }

    private void applyFrame(JSObject frame) {
        View target = container != null ? container : webView;
        if (target == null || frame == null) {
            return;
        }
        float scale = density();
        int width = Math.round((float) frame.optDouble("width", 0) * scale);
        int height = Math.round((float) frame.optDouble("height", 0) * scale);
        // Mutate the params the PARENT generated for the container
        // instead of replacing them: the bridge parent is a
        // CoordinatorLayout, which casts child params to its own
        // LayoutParams type on measure — handing it
        // FrameLayout.LayoutParams crashes the app
        // (ClassCastException in shouldDodge). The WebView lives in
        // a wrapper FrameLayout so its own params stay FrameLayout's.
        ViewGroup.LayoutParams params = target.getLayoutParams();
        if (params != null) {
            params.width = width;
            params.height = height;
            target.setLayoutParams(params);
        }
        target.setX((float) frame.optDouble("x", 0) * scale);
        target.setY((float) frame.optDouble("y", 0) * scale);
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
        // Wrap the WebView in a FrameLayout: the bridge parent is a
        // CoordinatorLayout, and addView without params lets it
        // generate its OWN LayoutParams type for the container —
        // the WebView itself only ever sees FrameLayout params.
        FrameLayout wrapper = new FrameLayout(getContext());
        wrapper.addView(
            created,
            new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));
        ViewGroup parent = (ViewGroup) getBridge().getWebView().getParent();
        parent.addView(wrapper);
        container = wrapper;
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
                } else if ("paragraphAction".equals(type)) {
                    // Per-paragraph Dịch button tap (#221): forward the
                    // probe index + captured paragraph text; unknown
                    // types keep being dropped silently.
                    JSObject data = new JSObject();
                    data.put("action", message.optString("action"));
                    data.put("index", message.optInt("index"));
                    data.put("text", message.optString("text"));
                    getActivity().runOnUiThread(() -> notifyListeners("paragraphAction", data));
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
                    View host = container != null ? container : webView;
                    ViewGroup parent = (ViewGroup) host.getParent();
                    if (parent != null) {
                        parent.removeView(host);
                    }
                    if (container != null) {
                        container.removeView(webView);
                    }
                    webView.destroy();
                    webView = null;
                    container = null;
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

    /**
     * JPEG snapshot of the article WebView's visible page, drawn
     * while it is still shown so the React host can paint it behind
     * a sheet after {@code setVisible(false)} hides the native view
     * (the native view sits above the React DOM, so a sheet cannot
     * overlay it directly). Best-effort by contract: resolves
     * {@code {dataUrl: ""}} on any failure (no view, zero size,
     * draw/encode failure) and never rejects — the host falls back
     * to its plain container. Only the article WebView is drawn;
     * the bridge WebView is never touched.
     */
    @PluginMethod
    public void captureSnapshot(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            // Detached/no activity: still settle the call (empty
            // snapshot) instead of dereferencing outside the try.
            JSObject result = new JSObject();
            result.put("dataUrl", "");
            call.resolve(result);
            return;
        }
        activity.runOnUiThread(
            () -> {
                String dataUrl = "";
                Bitmap bitmap = null;
                try {
                    if (webView != null
                        && webView.getWidth() > 0
                        && webView.getHeight() > 0) {
                        bitmap = Bitmap.createBitmap(
                            webView.getWidth(),
                            webView.getHeight(),
                            Bitmap.Config.ARGB_8888);
                        webView.draw(new Canvas(bitmap));
                        ByteArrayOutputStream stream = new ByteArrayOutputStream();
                        if (bitmap.compress(Bitmap.CompressFormat.JPEG, 70, stream)) {
                            dataUrl = "data:image/jpeg;base64,"
                                + Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP);
                        }
                    }
                } catch (Throwable ignored) {
                    // Best-effort snapshot: any draw/encode failure
                    // resolves empty, never throws into JS.
                    dataUrl = "";
                } finally {
                    if (bitmap != null && !bitmap.isRecycled()) {
                        bitmap.recycle();
                    }
                }
                JSObject result = new JSObject();
                result.put("dataUrl", dataUrl);
                call.resolve(result);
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
