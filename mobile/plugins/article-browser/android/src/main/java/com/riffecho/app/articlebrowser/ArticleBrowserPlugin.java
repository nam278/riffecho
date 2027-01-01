package com.riffecho.app.articlebrowser;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.PixelCopy;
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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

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
    private boolean snapshotCaptureInFlight;
    // Main-thread only: bumped on every setVisible so a fade-out
    // interrupted by a re-show cannot hide the view afterwards.
    private int visibleFadeGeneration;
    private boolean snapshotSoftwareLayerActive;
    private int snapshotPreviousLayerType;
    private String lastOpenedUrl = "";
    // JPEG scale/compress/base64 for snapshot backdrops runs here,
    // OFF the main thread: doing it in the PixelCopy callback froze
    // the bridge UI (same main thread) for tens of ms on every
    // sheet open from the reader. The plugin lives for the app
    // session, so the single daemon worker is never shut down;
    // settle-once state is only ever touched back on the main
    // handler inside encodeAndSettleSnapshot.
    private final ExecutorService snapshotEncodeExecutor =
        Executors.newSingleThreadExecutor(runnable -> {
            Thread thread =
                new Thread(runnable, "article-snapshot-encode");
            thread.setDaemon(true);
            return thread;
        });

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
                } else if ("pageBackground".equals(type)) {
                    // Page background colour for the bottom clearance
                    // strip (owner 2027-01-02).
                    JSObject data = new JSObject();
                    data.put("color", message.optString("color"));
                    getActivity().runOnUiThread(() -> notifyListeners("pageBackground", data));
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
        Integer fadeMsValue = call.getInt("fadeMs");
        long fadeMs = fadeMsValue == null ? 0 : fadeMsValue.longValue();
        getActivity().runOnUiThread(
            () -> {
                // Hide only: the view stays in the hierarchy so the
                // page (state + scroll) survives the sheet round-trip.
                // A fade-out crossfades over the snapshot the host
                // paints beneath; generation-guarded so a re-show
                // interrupting the fade always wins.
                if (webView != null) {
                    visibleFadeGeneration += 1;
                    int generation = visibleFadeGeneration;
                    webView.animate().cancel();
                    if (show) {
                        webView.setAlpha(1f);
                        webView.setVisibility(View.VISIBLE);
                    } else if (fadeMs > 0) {
                        webView.animate()
                            .alpha(0f)
                            .setDuration(fadeMs)
                            .setListener(new AnimatorListenerAdapter() {
                                @Override
                                public void onAnimationEnd(Animator animation) {
                                    if (generation == visibleFadeGeneration
                                        && webView != null) {
                                        webView.setVisibility(View.INVISIBLE);
                                        webView.setAlpha(1f);
                                    }
                                }
                            })
                            .start();
                    } else {
                        webView.setAlpha(1f);
                        webView.setVisibility(View.INVISIBLE);
                    }
                }
                call.resolve();
            });
    }

    /**
     * JPEG snapshot of the article WebView's visible page, drawn
     * while it is still shown so the React host can paint it behind
     * a sheet after {@code setVisible(false)} hides the native view
     * (the native view sits above the React DOM, so a sheet cannot
     * overlay it directly). Primary capture is {@code PixelCopy}
     * from the window surface over the view's rect: drawing a
     * hardware-accelerated WebView into a software Bitmap comes
     * back blank/gray on real devices (notably Xiaomi), while the
     * emulator's software GL hid that. If PixelCopy errors or
     * returns a blank bitmap, fall back to the temporary SOFTWARE
     * layer + {@code postVisualStateCallback} draw. A settle-once
     * timeout bounds the whole attempt. Best-effort by contract:
     * resolves {@code {dataUrl: ""}} on any failure (no view, zero
     * size, copy/draw/encode failure) and never rejects — the host
     * falls back to its plain container. Only the article surface
     * is copied; the bridge WebView is never touched.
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
                WebView target = webView;
                if (target == null
                    || target.getWidth() <= 0
                    || target.getHeight() <= 0
                    || snapshotCaptureInFlight) {
                    JSObject empty = new JSObject();
                    empty.put("dataUrl", "");
                    call.resolve(empty);
                    return;
                }
                snapshotCaptureInFlight = true;
                snapshotSoftwareLayerActive = false;
                // Settle-once across PixelCopy / software-draw
                // fallback / timeout: whichever path settles first
                // restores state and resolves; late paths recycle
                // their bitmaps and drop. The host races this call
                // with its own budget and falls back to a plain
                // container on expiry, so a slow capture only ever
                // costs the backdrop, never the sheet.
                AtomicBoolean settled = new AtomicBoolean(false);
                Handler handler = new Handler(Looper.getMainLooper());
                Runnable timeout = () -> {
                    if (!settled.get()) {
                        Log.w("ArticleBrowser", "snapshot capture timed out");
                    }
                    settleSnapshotCapture(call, settled, target, "");
                };
                handler.postDelayed(timeout, 1800);
                Bitmap pixels = null;
                try {
                    int[] location = new int[2];
                    target.getLocationInWindow(location);
                    Rect rect = new Rect(
                        location[0],
                        location[1],
                        location[0] + target.getWidth(),
                        location[1] + target.getHeight());
                    pixels = Bitmap.createBitmap(
                        rect.width(), rect.height(), Bitmap.Config.ARGB_8888);
                    Bitmap capturedPixels = pixels;
                    PixelCopy.request(
                        activity.getWindow(),
                        rect,
                        capturedPixels,
                        copyResult -> {
                            if (settled.get()) {
                                recycleBitmap(capturedPixels);
                                return;
                            }
                            if (copyResult == PixelCopy.SUCCESS
                                && !isBlankBitmap(capturedPixels)) {
                                encodeAndSettleSnapshot(
                                    call, settled, target, capturedPixels, handler);
                                return;
                            }
                            Log.w(
                                "ArticleBrowser",
                                "PixelCopy snapshot unavailable (result="
                                    + copyResult
                                    + ")");
                            recycleBitmap(capturedPixels);
                            startSoftwareSnapshotFallback(call, target, settled, handler);
                        },
                        handler);
                } catch (Throwable failure) {
                    recycleBitmap(pixels);
                    Log.w("ArticleBrowser", "PixelCopy snapshot failed", failure);
                    startSoftwareSnapshotFallback(call, target, settled, handler);
                }
            });
    }

    /**
     * Settles a snapshot capture exactly once: clears the in-flight
     * flag, restores the layer type if the software fallback ran,
     * and resolves the call. Losers (late callback/timeout) no-op.
     * All state touched here is main-thread only.
     */
    private void settleSnapshotCapture(
        PluginCall call, AtomicBoolean settled, WebView target, String dataUrl
    ) {
        if (!settled.compareAndSet(false, true)) {
            return;
        }
        snapshotCaptureInFlight = false;
        if (snapshotSoftwareLayerActive) {
            snapshotSoftwareLayerActive = false;
            if (target != null) {
                try {
                    target.setLayerType(snapshotPreviousLayerType, null);
                } catch (Throwable failure) {
                    // Best-effort restore must never lose the resolve.
                    Log.w(
                        "ArticleBrowser",
                        "snapshot layer restore failed",
                        failure);
                }
            }
        }
        JSObject result = new JSObject();
        result.put("dataUrl", dataUrl);
        call.resolve(result);
    }

    /**
     * Encodes {@code source} (ownership transferred: recycled on
     * every path) on the snapshot worker thread, then settles back
     * on the main handler. The encode is the expensive part
     * (scale + JPEG compress + base64), so keeping it off the main
     * thread is what makes the sheet-open tap feel instant instead
     * of dropping frames in the bridge UI. If the timeout settles
     * first, the late post no-ops in settleSnapshotCapture and the
     * bitmap is still recycled here.
     */
    private void encodeAndSettleSnapshot(
        PluginCall call, AtomicBoolean settled, WebView target,
        Bitmap source, Handler handler
    ) {
        try {
            snapshotEncodeExecutor.execute(() -> {
                String dataUrl = "";
                try {
                    // A capture taken right after a scroll can be
                    // mostly black placeholder tiles that have not
                    // rasterized yet; settle empty (plain container)
                    // instead of painting that black block behind
                    // the sheet. The PixelCopy path already fell
                    // back to a forced software draw before here.
                    if (!isBlankBitmap(source)) {
                        dataUrl = encodeBitmapJpeg(source);
                    }
                } catch (Throwable failure) {
                    Log.w(
                        "ArticleBrowser",
                        "snapshot encode failed",
                        failure);
                } finally {
                    recycleBitmap(source);
                }
                String resolved = dataUrl;
                handler.post(
                    () -> settleSnapshotCapture(call, settled, target, resolved));
            });
        } catch (Throwable failure) {
            // Worker rejected the task (shutting down): recycle on
            // this thread and settle empty on the main handler.
            Log.w("ArticleBrowser", "snapshot encode dispatch failed", failure);
            recycleBitmap(source);
            handler.post(
                () -> settleSnapshotCapture(call, settled, target, ""));
        }
    }

    /**
     * Fallback capture when PixelCopy is unavailable or blank:
     * temporarily switch to a SOFTWARE layer, wait for the next
     * compositor frame, then draw. The settle helper restores the
     * previous layer type on every path.
     */
    private void startSoftwareSnapshotFallback(
        PluginCall call, WebView target, AtomicBoolean settled, Handler handler
    ) {
        if (settled.get() || snapshotSoftwareLayerActive) {
            return;
        }
        try {
            snapshotPreviousLayerType = target.getLayerType();
            snapshotSoftwareLayerActive = true;
            target.setLayerType(View.LAYER_TYPE_SOFTWARE, null);
            target.postVisualStateCallback(
                SystemClock.uptimeMillis(),
                new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long requestId) {
                        if (settled.get()) {
                            return;
                        }
                        Bitmap drawn = null;
                        try {
                            drawn = drawSnapshotBitmap(target);
                        } catch (Throwable failure) {
                            Log.w(
                                "ArticleBrowser",
                                "snapshot capture failed",
                                failure);
                        }
                        if (drawn == null) {
                            settleSnapshotCapture(call, settled, target, "");
                            return;
                        }
                        encodeAndSettleSnapshot(
                            call, settled, target, drawn, handler);
                    }
                });
        } catch (Throwable failure) {
            Log.w("ArticleBrowser", "software snapshot fallback failed", failure);
            settleSnapshotCapture(call, settled, target, "");
        }
    }

    /**
     * Encodes a full-size captured bitmap as a backdrop JPEG:
     * widths above 720px are scaled down first and quality is 50
     * (the host blurs the snapshot behind a sheet, so huge
     * real-device surfaces would otherwise balloon memory, the
     * base64 payload and the encode time on the tap). Does not
     * recycle {@code source}; the scaled copy is recycled internally.
     */
    private String encodeBitmapJpeg(Bitmap source) {
        if (source == null || source.getWidth() <= 0 || source.getHeight() <= 0) {
            return "";
        }
        Bitmap scaled = source;
        try {
            if (source.getWidth() > 720) {
                int targetWidth = 720;
                int targetHeight = Math.max(
                    1,
                    Math.round(
                        source.getHeight() * (720f / source.getWidth())));
                scaled = Bitmap.createScaledBitmap(
                    source, targetWidth, targetHeight, true);
            }
            ByteArrayOutputStream stream = new ByteArrayOutputStream();
            if (scaled.compress(Bitmap.CompressFormat.JPEG, 50, stream)) {
                return "data:image/jpeg;base64,"
                    + Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP);
            }
            return "";
        } finally {
            if (scaled != source) {
                recycleBitmap(scaled);
            }
        }
    }

    /**
     * True for a blank capture: either every sampled pixel is
     * identical (uniform surface), or most samples are near-black.
     * The mostly-black case is the right-after-scroll capture —
     * tiles that have not rasterized yet present as black
     * placeholders, so the snapshot would paint a black block
     * behind the sheet for a frame. Rejecting it routes PixelCopy
     * to the forced software-draw fallback, and a still-black
     * fallback settles empty onto the plain container.
     */
    private boolean isBlankBitmap(Bitmap bitmap) {
        try {
            int width = bitmap.getWidth();
            int height = bitmap.getHeight();
            if (width <= 0 || height <= 0) {
                return true;
            }
            int first = bitmap.getPixel(0, 0);
            int stepX = Math.max(1, width / 24);
            int stepY = Math.max(1, height / 24);
            int samples = 0;
            int equalToFirst = 0;
            int nearBlack = 0;
            for (int y = 0; y < height; y += stepY) {
                for (int x = 0; x < width; x += stepX) {
                    int pixel = bitmap.getPixel(x, y);
                    samples += 1;
                    if (pixel == first) {
                        equalToFirst += 1;
                    }
                    int red = (pixel >> 16) & 0xFF;
                    int green = (pixel >> 8) & 0xFF;
                    int blue = pixel & 0xFF;
                    if (red < 12 && green < 12 && blue < 12) {
                        nearBlack += 1;
                    }
                }
            }
            if (samples > 0 && equalToFirst == samples) {
                return true;
            }
            return samples > 0 && nearBlack > samples * 55 / 100;
        } catch (Throwable ignored) {
            return false;
        }
    }

    private void recycleBitmap(Bitmap bitmap) {
        if (bitmap != null && !bitmap.isRecycled()) {
            bitmap.recycle();
        }
    }

    /**
     * Draws the target WebView into a backdrop-sized bitmap (the
     * host blurs the snapshot behind a sheet, so widths above
     * 720px are scaled down — huge real-device surfaces otherwise
     * balloon memory and the base64 payload). Runs on the main
     * thread (the draw must); encoding is handed to
     * encodeAndSettleSnapshot, which recycles the returned bitmap.
     */
    private Bitmap drawSnapshotBitmap(WebView target) {
        int sourceWidth = target.getWidth();
        int sourceHeight = target.getHeight();
        float scale = Math.min(1f, 720f / sourceWidth);
        int targetWidth = Math.max(1, Math.round(sourceWidth * scale));
        int targetHeight = Math.max(1, Math.round(sourceHeight * scale));
        Bitmap bitmap = Bitmap.createBitmap(
            targetWidth, targetHeight, Bitmap.Config.ARGB_8888);
        try {
            Canvas canvas = new Canvas(bitmap);
            if (scale != 1f) {
                canvas.scale(scale, scale);
            }
            target.draw(canvas);
            return bitmap;
        } catch (Throwable failure) {
            bitmap.recycle();
            throw failure;
        }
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
