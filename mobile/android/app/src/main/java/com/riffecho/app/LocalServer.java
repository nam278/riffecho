package com.riffecho.app;

import android.content.Context;
import android.content.res.AssetManager;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Serves the bundled Capacitor {@code public} assets over loopback HTTP —
 * the Android mirror of iOS {@code LocalServer.swift}.
 *
 * <p>The YouTube IFrame API rejects Capacitor's default
 * {@code https://localhost} asset serving on iOS (error 153), so both
 * platforms run the WebView from the same real http origin
 * {@code http://127.0.0.1:51823} (see {@code LOCAL_SERVER_ORIGIN} in
 * {@code capacitor.config.ts}). This server binds <b>only</b> to
 * 127.0.0.1; it is never reachable from the LAN. Cleartext to loopback
 * is permitted solely by {@code res/xml/network_security_config.xml}.
 */
final class LocalServer {
    static final int PORT = 51823;
    private static final String TAG = "LocalServer";
    private static final int MAX_HEADER_BYTES = 1_048_576;
    private static final int MAX_RETRIES = 3;

    private static volatile boolean started = false;

    /** Bounded per-connection handlers (loopback-only, but still capped). */
    private static final ExecutorService CLIENT_POOL = Executors.newFixedThreadPool(
            8,
            runnable -> {
                Thread thread = new Thread(runnable, "LocalServer-client");
                thread.setDaemon(true);
                return thread;
            });

    private LocalServer() {}

    /**
     * Starts the listener (once) and waits boundedly for the bind, so the
     * WebView's first load of {@code server.url} cannot race a slow start.
     */
    static void start(Context context) {
        synchronized (LocalServer.class) {
            if (started) return;
            started = true;
        }
        CountDownLatch ready = new CountDownLatch(1);
        Thread thread = new Thread(() -> bindLoop(context.getApplicationContext(), ready), "LocalServer");
        thread.setDaemon(true);
        thread.start();
        try {
            ready.await(2, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    /**
     * Terminal exits (bind exhausted, accept loop died) re-arm
     * {@code started} so a later {@code start()} — e.g. Activity
     * recreation — can retry instead of no-oping on a dead server
     * (#185-style review of the Android prep commit; Swift re-arms too).
     */
    private static void bindLoop(Context context, CountDownLatch ready) {
        try {
            bindLoopInternal(context, ready);
        } finally {
            synchronized (LocalServer.class) {
                started = false;
            }
        }
    }

    private static void bindLoopInternal(Context context, CountDownLatch ready) {
        AssetManager assets = context.getAssets();
        for (int attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            ServerSocket server;
            try {
                server = new ServerSocket(PORT, 50, InetAddress.getByName("127.0.0.1"));
            } catch (IOException e) {
                Log.w(TAG, "bind failed (attempt " + attempt + "): " + e);
                if (attempt == MAX_RETRIES) {
                    ready.countDown();
                    return;
                }
                try {
                    Thread.sleep(500);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    ready.countDown();
                    return;
                }
                continue;
            }
            Log.i(TAG, "serving http://127.0.0.1:" + PORT + " (assets/public)");
            ready.countDown();
            try {
                while (true) {
                    Socket client = server.accept();
                    CLIENT_POOL.execute(() -> handle(assets, client));
                }
            } catch (IOException e) {
                Log.w(TAG, "accept loop ended: " + e);
            } finally {
                try {
                    server.close();
                } catch (IOException ignored) {
                    // already closed
                }
            }
            return;
        }
    }

    private static void handle(AssetManager assets, Socket client) {
        try (client) {
            client.setSoTimeout(5000);
            String request = readHeader(client.getInputStream());
            byte[] response = response(assets, request);
            OutputStream out = client.getOutputStream();
            out.write(response);
            out.flush();
        } catch (IOException e) {
            Log.w(TAG, "request failed: " + e);
        }
    }

    /** Accumulates until the header terminator arrives (or the size cap). */
    private static String readHeader(InputStream in) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] chunk = new byte[8192];
        while (buffer.size() < MAX_HEADER_BYTES) {
            int read = in.read(chunk);
            if (read < 0) break;
            buffer.write(chunk, 0, read);
            String soFar = buffer.toString(StandardCharsets.UTF_8);
            if (soFar.contains("\r\n\r\n")) break;
        }
        return buffer.toString(StandardCharsets.UTF_8);
    }

    private static byte[] response(AssetManager assets, String request) {
        String[] lines = request.split("\r\n");
        String firstLine = lines.length > 0 ? lines[0] : "";
        String[] parts = firstLine.split(" ");
        if (parts.length < 2) return error(400, "Bad Request", false);

        String method = parts[0];
        if (!"GET".equals(method) && !"HEAD".equals(method)) {
            return error(405, "Method Not Allowed", false);
        }

        String rawPath = parts[1];
        int query = rawPath.indexOf('?');
        String path = query >= 0 ? rawPath.substring(0, query) : rawPath;
        String decoded = percentDecode(path);

        String resolvedAsset = resolve(assets, decoded);
        boolean headOnly = "HEAD".equals(method);
        if (resolvedAsset == null) return error(404, "Not Found", headOnly);

        byte[] body;
        try (InputStream in = assets.open(resolvedAsset)) {
            body = in.readAllBytes();
        } catch (IOException e) {
            return error(404, "Not Found", headOnly);
        }

        boolean isIndex = resolvedAsset.endsWith("index.html");
        String cache = isIndex
                ? "no-cache"
                : (decoded.startsWith("/assets/")
                        ? "public, max-age=31536000, immutable"
                        : "public, max-age=3600");
        String ext = extensionOf(resolvedAsset);
        String head = "HTTP/1.1 200 OK\r\n"
                + "Content-Type: " + mimeType(ext) + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: " + cache + "\r\n"
                + "Connection: close\r\n\r\n";
        byte[] headBytes = head.getBytes(StandardCharsets.UTF_8);
        if ("HEAD".equals(method)) return headBytes;
        byte[] out = new byte[headBytes.length + body.length];
        System.arraycopy(headBytes, 0, out, 0, headBytes.length);
        System.arraycopy(body, 0, out, headBytes.length, body.length);
        return out;
    }

    /**
     * Maps a request path to an asset inside {@code public}, with an SPA
     * fallback to {@code index.html} for extensionless paths. Returns null
     * outside {@code public} (traversal attempts included).
     */
    private static String resolve(AssetManager assets, String decodedPath) {
        String relative = decodedPath.startsWith("/")
                ? decodedPath.substring(1)
                : decodedPath;
        if (relative.contains("..")) return null;
        String candidate = relative.isEmpty() ? "public/index.html" : "public/" + relative;
        try (InputStream probe = assets.open(candidate)) {
            return candidate;
        } catch (FileNotFoundException e) {
            if (extensionOf(decodedPath).isEmpty()) {
                return "public/index.html";
            }
            return null;
        } catch (IOException e) {
            return null;
        }
    }

    private static byte[] error(int status, String reason, boolean headOnly) {
        String head = "HTTP/1.1 " + status + " " + reason + "\r\n"
                + "Content-Type: text/plain\r\n"
                + "Content-Length: " + reason.length() + "\r\n"
                + "Connection: close\r\n\r\n";
        // HEAD responses carry headers only, errors included.
        return (headOnly ? head : head + reason).getBytes(StandardCharsets.UTF_8);
    }

    private static String extensionOf(String path) {
        int slash = path.lastIndexOf('/');
        int dot = path.lastIndexOf('.');
        if (dot < 0 || dot < slash || dot == path.length() - 1) return "";
        return path.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    /** Percent-decodes a path (the {@code +} in paths is a literal plus). */
    private static String percentDecode(String value) {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c == '%' && i + 2 < value.length()) {
                int hi = Character.digit(value.charAt(i + 1), 16);
                int lo = Character.digit(value.charAt(i + 2), 16);
                if (hi >= 0 && lo >= 0) {
                    bytes.write((hi << 4) + lo);
                    i += 2;
                    continue;
                }
            }
            byte[] encoded = String.valueOf(c).getBytes(StandardCharsets.UTF_8);
            bytes.write(encoded, 0, encoded.length);
        }
        return bytes.toString(StandardCharsets.UTF_8);
    }

    private static String mimeType(String ext) {
        switch (ext) {
            case "html": return "text/html; charset=utf-8";
            case "js":
            case "mjs": return "text/javascript; charset=utf-8";
            case "css": return "text/css; charset=utf-8";
            case "json":
            case "map": return "application/json; charset=utf-8";
            case "png": return "image/png";
            case "jpg":
            case "jpeg": return "image/jpeg";
            case "gif": return "image/gif";
            case "svg": return "image/svg+xml";
            case "ico": return "image/x-icon";
            case "wasm": return "application/wasm";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            case "txt": return "text/plain; charset=utf-8";
            case "mp4": return "video/mp4";
            case "webm": return "video/webm";
            case "mp3": return "audio/mpeg";
            case "wav": return "audio/wav";
            default: return "application/octet-stream";
        }
    }
}
