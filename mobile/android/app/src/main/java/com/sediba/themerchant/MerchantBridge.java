package com.sediba.themerchant;

import android.webkit.JavascriptInterface;

/**
 * Methods the injected page script can call. Only the trusted Merchant page is
 * loaded in this WebView, and every method is local to the phone.
 */
public final class MerchantBridge {

    private final MainActivity activity;

    MerchantBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public void saveFile(String name, String mime, String base64) {
        activity.saveDownload(name, mime, base64);
    }

    @JavascriptInterface
    public void printPage() {
        activity.printCurrentPage();
    }

    @JavascriptInterface
    public void showMessage(String message) {
        activity.showToast(message);
    }
}
