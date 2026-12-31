package com.sediba.themerchant;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewAssetLoader;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends BridgeActivity {

    private static final String LIVE_HOST = "refiner-m2be.vercel.app";
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String BRIDGE_URL = "https://" + ASSET_HOST + "/assets/merchant-bridge.js";
    private static final String DOWNLOAD_FOLDER = "The Merchant";
    private static final int STORAGE_REQUEST = 4301;

    private WebView webView;
    private WebViewAssetLoader assetLoader;
    private WebView popupWebView;
    private ExecutorService fileExecutor;
    private PendingSave pendingStorageSave;

    private static final class PendingSave {

        final String name;
        final String mime;
        final byte[] bytes;

        PendingSave(String name, String mime, byte[] bytes) {
            this.name = name;
            this.mime = mime;
            this.bytes = bytes;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Bridge bridge = getBridge();
        if (bridge == null || bridge.getWebView() == null) {
            return;
        }

        webView = bridge.getWebView();
        assetLoader = new WebViewAssetLoader.Builder()
            .setDomain(ASSET_HOST)
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
            .build();
        fileExecutor = Executors.newSingleThreadExecutor();

        configureWebView(bridge);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView(Bridge bridge) {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setSupportMultipleWindows(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        // The live site is HTTPS. Never let a page pull in insecure content.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        // Sign-in uses localStorage; cookies keep a popup flow on the same account.
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new MerchantBridge(this), "MerchantAndroid");
        webView.setWebViewClient(new MerchantWebViewClient(bridge, assetLoader));
        webView.setWebChromeClient(new MerchantChromeClient(bridge));
    }

    /**
     * Keeps Capacitor's secure navigation, serves the bridge file from the APK
     * assets, and injects it after each page starts and finishes loading.
     */
    private final class MerchantWebViewClient extends BridgeWebViewClient {

        private final WebViewAssetLoader loader;

        MerchantWebViewClient(Bridge bridge, WebViewAssetLoader loader) {
            super(bridge);
            this.loader = loader;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            WebResourceResponse local = loader.shouldInterceptRequest(request.getUrl());
            if (local != null) {
                return local;
            }
            return super.shouldInterceptRequest(view, request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isLiveUrl(uri.toString())) {
                return false;
            }
            // Subframes may load their own HTTPS content. A main-frame link to
            // another site opens in the phone's browser, not inside this shell.
            if (!request.isForMainFrame()) {
                return false;
            }
            if ("https".equalsIgnoreCase(uri.getScheme())) {
                openExternally(uri);
                return true;
            }
            // Let Capacitor handle mailto:, tel: and similar links.
            return super.shouldOverrideUrlLoading(view, request);
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            super.onPageStarted(view, url, favicon);
            if (isLiveUrl(url)) {
                injectBridge(view);
            }
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            if (isLiveUrl(url)) {
                injectBridge(view);
            }
        }
    }

    /**
     * Capacitor's chrome client already handles camera permission requests,
     * JavaScript dialogs and file choosers. This adds pop-up handling so a
     * sign-in or password-recovery link opened with target=_blank stays in the
     * app and shares the same WebView session and cookies.
     */
    private final class MerchantChromeClient extends BridgeWebChromeClient {

        MerchantChromeClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            if (resultMsg == null || !(resultMsg.obj instanceof WebView.WebViewTransport)) {
                return false;
            }

            final WebView popup = new WebView(MainActivity.this);
            popup.getSettings().setJavaScriptEnabled(true);
            popup.getSettings().setDomStorageEnabled(true);
            popup.setWebViewClient(
                new WebViewClient() {
                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                        routePopup(request.getUrl());
                        return true;
                    }

                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, String url) {
                        routePopup(Uri.parse(url));
                        return true;
                    }

                    @Override
                    public void onPageStarted(WebView v, String url, Bitmap favicon) {
                        if (url != null && !"about:blank".equals(url)) {
                            routePopup(Uri.parse(url));
                        }
                    }
                }
            );

            popupWebView = popup;
            WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
            transport.setWebView(popup);
            resultMsg.sendToTarget();
            return true;
        }
    }

    private void routePopup(Uri uri) {
        if (uri == null) {
            return;
        }
        String url = uri.toString();
        if (url.isEmpty() || "about:blank".equals(url)) {
            return;
        }

        final WebView popup = popupWebView;
        popupWebView = null;

        runOnUiThread(() -> {
            if (webView == null) {
                return;
            }
            if (isLiveUrl(url)) {
                webView.loadUrl(url);
            } else if ("https".equalsIgnoreCase(uri.getScheme())) {
                openExternally(uri);
            } else if (uri.getScheme() != null) {
                openExternally(uri);
            }
            if (popup != null && popup != webView) {
                popup.destroy();
            }
        });
    }

    private void injectBridge(WebView view) {
        String js =
            "(function(){try{" +
            "if(window.__merchantAndroidBridge){return;}" +
            "if(document.getElementById('merchant-android-bridge')){return;}" +
            "var s=document.createElement('script');" +
            "s.id='merchant-android-bridge';" +
            "s.src='" +
            BRIDGE_URL +
            "';" +
            "s.async=false;" +
            "var root=document.head||document.documentElement;" +
            "if(root){root.appendChild(s);}" +
            "}catch(e){}})();";
        view.evaluateJavascript(js, null);
    }

    private static boolean isLiveUrl(String url) {
        if (url == null) {
            return false;
        }
        Uri uri = Uri.parse(url);
        return "https".equalsIgnoreCase(uri.getScheme()) && LIVE_HOST.equalsIgnoreCase(uri.getHost());
    }

    private void openExternally(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (ActivityNotFoundException error) {
            showToast("No app on this phone can open that link.");
        }
    }

    /** Called from the page script for blob: and data: downloads. */
    void saveDownload(String rawName, String rawMime, String base64) {
        String name = safeFileName(rawName);
        String mime = rawMime == null || rawMime.trim().isEmpty() ? "application/octet-stream" : rawMime.trim();
        byte[] bytes;
        try {
            bytes = Base64.decode(base64 == null ? "" : base64, Base64.DEFAULT);
        } catch (IllegalArgumentException error) {
            runOnUiThread(() -> Toast.makeText(this, "The download was not a valid file.", Toast.LENGTH_LONG).show());
            return;
        }

        PendingSave save = new PendingSave(name, mime, bytes);
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P && !hasLegacyWritePermission()) {
            pendingStorageSave = save;
            runOnUiThread(() -> {
                if (ActivityCompat.shouldShowRequestPermissionRationale(this, Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
                    Toast.makeText(this, "Allow storage so The Merchant can save downloads.", Toast.LENGTH_LONG).show();
                }
                ActivityCompat.requestPermissions(this, new String[] { Manifest.permission.WRITE_EXTERNAL_STORAGE }, STORAGE_REQUEST);
            });
            return;
        }

        writeDownload(save);
    }

    private boolean hasLegacyWritePermission() {
        return (
            ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
        );
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        if (requestCode == STORAGE_REQUEST) {
            PendingSave save = pendingStorageSave;
            pendingStorageSave = null;
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted && save != null) {
                writeDownload(save);
            } else {
                showToast("Downloads need storage permission. Allow it in Settings to save files.");
            }
            return;
        }
        // Camera and file-chooser results belong to Capacitor's chrome client.
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    private void writeDownload(PendingSave save) {
        ExecutorService executor = fileExecutor;
        if (executor == null || executor.isShutdown()) {
            return;
        }
        executor.execute(
            () -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        writeWithMediaStore(save);
                    } else {
                        writeLegacyFile(save);
                    }
                    runOnUiThread(() ->
                        Toast.makeText(
                            this,
                            "Saved to Downloads/" + DOWNLOAD_FOLDER + "/" + save.name,
                            Toast.LENGTH_LONG
                        ).show()
                    );
                } catch (Exception error) {
                    runOnUiThread(() ->
                        Toast.makeText(this, "Could not save the file. Check free space and try again.", Toast.LENGTH_LONG).show()
                    );
                }
            }
        );
    }

    private void writeWithMediaStore(PendingSave save) throws IOException {
        ContentResolver resolver = getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, save.name);
        values.put(MediaStore.Downloads.MIME_TYPE, save.mime);
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/" + DOWNLOAD_FOLDER);
        values.put(MediaStore.Downloads.IS_PENDING, 1);

        Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) {
            throw new IOException("Downloads collection refused the file");
        }
        try {
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) {
                    throw new IOException("No output stream for download");
                }
                out.write(save.bytes);
                out.flush();
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, done, null, null);
        } catch (Exception error) {
            resolver.delete(uri, null, null);
            throw error;
        }
    }

    private void writeLegacyFile(PendingSave save) throws IOException {
        File downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        File folder = new File(downloads, DOWNLOAD_FOLDER);
        if (!folder.exists() && !folder.mkdirs()) {
            throw new IOException("Could not create the download folder");
        }
        File file = new File(folder, save.name);
        try (FileOutputStream out = new FileOutputStream(file)) {
            out.write(save.bytes);
            out.flush();
        }
        MediaScannerConnection.scanFile(this, new String[] { file.getAbsolutePath() }, new String[] { save.mime }, null);
    }

    private static String safeFileName(String rawName) {
        String name = rawName == null ? "" : rawName.trim();
        name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "-").replaceAll("^\\.+", "");
        if (name.isEmpty()) {
            name = "download";
        }
        if (name.length() > 120) {
            name = name.substring(name.length() - 120);
        }
        return name;
    }

    /** Called from the page script for window.print(). */
    void printCurrentPage() {
        runOnUiThread(() -> {
            if (webView == null) {
                return;
            }
            PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
            if (printManager == null) {
                Toast.makeText(this, "Printing is not available on this phone.", Toast.LENGTH_LONG).show();
                return;
            }
            String jobName = getString(R.string.app_name) + " page";
            PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(jobName);
            PrintAttributes attributes = new PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                .build();
            try {
                printManager.print(jobName, adapter, attributes);
            } catch (Exception error) {
                Toast.makeText(this, "Could not open the print dialog.", Toast.LENGTH_LONG).show();
            }
        });
    }

    void showToast(String message) {
        if (message == null || message.isEmpty()) {
            return;
        }
        runOnUiThread(() -> Toast.makeText(this, message, Toast.LENGTH_LONG).show());
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    public void onDestroy() {
        if (fileExecutor != null) {
            fileExecutor.shutdown();
        }
        if (popupWebView != null) {
            popupWebView.destroy();
            popupWebView = null;
        }
        super.onDestroy();
    }
}
