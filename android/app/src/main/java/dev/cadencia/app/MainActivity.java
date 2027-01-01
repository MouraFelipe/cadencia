package dev.cadencia.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String START = "https://appassets.androidplatform.net/index.html";
    private static final int FILE_REQUEST = 1;
    private static final int SAVE_REQUEST = 2;
    private static final int OPEN_REQUEST = 3;

    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private String pendingSaveBody;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        int background = Color.parseColor("#0e0e0c");
        webView.setBackgroundColor(background);
        getWindow().setStatusBarColor(background);
        getWindow().setNavigationBarColor(background);
        setContentView(webView);
        applySafeInsets(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);

        webView.addJavascriptInterface(new Bridge(), "CadenciaAndroid");
        webView.setWebViewClient(new AssetClient());
        webView.setWebChromeClient(new FileClient());
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        }
        webView.loadUrl(START);
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
    }

    private void applySafeInsets(WebView view) {
        if (Build.VERSION.SDK_INT >= 30) {
            view.setOnApplyWindowInsetsListener((target, insets) -> {
                Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                target.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        } else {
            view.setOnApplyWindowInsetsListener((target, insets) -> {
                target.setPadding(
                        insets.getSystemWindowInsetLeft(),
                        insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(),
                        insets.getSystemWindowInsetBottom());
                return insets;
            });
        }
        view.requestApplyInsets();
    }

    private void handleBack() {
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript(
                "(function(){var state=history.state;if(state&&state.cadenciaDialog!=null){history.back();return true;}return false;})()",
                result -> {
                    if ("true".equals(result) || webView == null) return;
                    if (webView.canGoBack()) webView.goBack();
                    else finish();
                });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBack();
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_REQUEST) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                result = new Uri[] {data.getData()};
            }
            if (fileCallback != null) fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
        if (requestCode == SAVE_REQUEST) {
            if (resultCode == RESULT_OK && data != null) writeSave(data.getData());
            else pendingSaveBody = null;
        }
        if (requestCode == OPEN_REQUEST) readOpen(resultCode, data);
    }

    private void notifySave(boolean ok) {
        if (webView == null) return;
        webView.post(() -> webView.evaluateJavascript(
                "window.__cadenciaSaveResult&&window.__cadenciaSaveResult(" + (ok ? "true" : "false") + ")",
                null));
    }

    private void writeSave(Uri uri) {
        String body = pendingSaveBody;
        pendingSaveBody = null;
        if (uri == null || body == null) {
            notifySave(false);
            return;
        }
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IOException("sem destino");
            out.write(bytes);
            out.flush();
            notifySave(true);
        } catch (Exception error) {
            try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                if (out != null) out.flush();
            } catch (Exception ignored) {
                /* a segunda abertura em wt apaga a sobra de uma gravação pela metade */
            }
            notifySave(false);
        }
    }

    private final class Bridge {
        @JavascriptInterface
        public void saveText(String name, String contents, String mime) {
            runOnUiThread(() -> {
                pendingSaveBody = contents == null ? "" : contents;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(mime == null || mime.isEmpty() ? "application/json" : mime);
                intent.putExtra(Intent.EXTRA_TITLE, name == null || name.isEmpty() ? "cadencia.json" : name);
                try {
                    startActivityForResult(intent, SAVE_REQUEST);
                } catch (ActivityNotFoundException ignored) {
                    pendingSaveBody = null;
                    notifySave(false);
                }
            });
        }

        @JavascriptInterface
        public void openText() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
                        "application/json", "text/plain", "application/octet-stream", "*/*"
                });
                try {
                    startActivityForResult(intent, OPEN_REQUEST);
                } catch (ActivityNotFoundException ignored) {
                    deliverOpen(false);
                }
            });
        }
    }

    private void readOpen(int resultCode, Intent data) {
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            deliverOpen(null);
            return;
        }
        try (InputStream in = getContentResolver().openInputStream(data.getData())) {
            if (in == null) throw new IOException("sem origem");
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[4096];
            int read;
            while ((read = in.read(chunk)) != -1) buffer.write(chunk, 0, read);
            deliverOpen(buffer.toString(StandardCharsets.UTF_8.name()));
        } catch (Exception ignored) {
            deliverOpen(false);
        }
    }

    private void deliverOpen(Object value) {
        if (webView == null) return;
        String argument = "null";
        if (value instanceof String text) argument = JSONObject.quote(text);
        else if (Boolean.FALSE.equals(value)) argument = "false";
        String script = "window.__cadenciaOpenResult&&window.__cadenciaOpenResult(" + argument + ")";
        webView.post(() -> webView.evaluateJavascript(script, null));
    }

    private final class FileClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            try {
                startActivityForResult(params.createIntent(), FILE_REQUEST);
            } catch (ActivityNotFoundException ignored) {
                fileCallback = null;
                callback.onReceiveValue(null);
                return false;
            }
            return true;
        }
    }

    private final class AssetClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null || !"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost())) return null;
            String path = uri.getPath();
            if (path == null || path.isEmpty() || "/".equals(path)) path = "/index.html";
            if (path.contains("..") || path.contains("//")) return notFound();
            String asset = "www" + path;
            try {
                InputStream stream = getAssets().open(asset);
                return response(path, stream);
            } catch (IOException ignored) {
                return notFound();
            }
        }
    }

    private WebResourceResponse response(String path, InputStream stream) {
        String mime = mimeFor(path);
        boolean text = mime.startsWith("text/") || "application/json".equals(mime) || "image/svg+xml".equals(mime);
        Map<String, String> headers = Map.of("Access-Control-Allow-Origin", "*");
        return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", headers, stream);
    }

    private WebResourceResponse notFound() {
        byte[] body = "Not Found".getBytes(StandardCharsets.UTF_8);
        return new WebResourceResponse(
                "text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(body));
    }

    private static String mimeFor(String path) {
        String lower = path.toLowerCase(Locale.US);
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "text/javascript";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }
}
