/**
 * Bridge between the live Merchant page and the Android shell.
 *
 * Loaded after the page starts. Every helper is safe on the normal web: when
 * `window.MerchantAndroid` is absent the page keeps its browser behaviour.
 */
import { installBarcodeDetector } from "./barcode-detector.js";

if (!window.__merchantAndroidBridge) {
  installBarcodeDetector(window);

  const native = window.MerchantAndroid;

  function toast(message) {
    if (native && typeof native.showMessage === "function") {
      try {
        native.showMessage(String(message));
        return;
      } catch (error) {
        // Fall through to the page's own alert as a last resort.
      }
    }
  }

  function cleanName(name, fallback) {
    const base = String(name || fallback || "download")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
      .replace(/^\.+/, "")
      .trim();
    return base || "download";
  }

  function saveBase64(name, mime, base64) {
    if (!native || typeof native.saveFile !== "function") return false;
    try {
      native.saveFile(cleanName(name), String(mime || "application/octet-stream"), String(base64 || ""));
      return true;
    } catch (error) {
      toast("The file could not be saved. Check free space and try again.");
      return false;
    }
  }

  function saveBlob(name, blob) {
    if (!native || typeof native.saveFile !== "function") return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const text = String(reader.result || "");
      const comma = text.indexOf(",");
      if (comma < 0) {
        toast("The file could not be prepared for download.");
        return;
      }
      saveBase64(name, blob.type || "application/octet-stream", text.slice(comma + 1));
    };
    reader.onerror = () => toast("The file could not be read for download.");
    reader.readAsDataURL(blob);
  }

  /** Save an anchor's blob: or data: target through Android's Download folder. */
  function handleDownload(anchor) {
    if (!anchor || !anchor.hasAttribute || !anchor.hasAttribute("download")) return false;
    const name = anchor.getAttribute("download") || "download";
    const rawHref = anchor.getAttribute("href") || "";
    const href = rawHref || anchor.href || "";
    if (!href.startsWith("blob:") && !href.startsWith("data:")) return false;

    if (href.startsWith("data:")) {
      const comma = href.indexOf(",");
      if (comma < 0) return false;
      const meta = href.slice(5, comma);
      const mime = meta.split(";")[0] || "application/octet-stream";
      const isBase64 = /;base64/i.test(meta);
      const payload = href.slice(comma + 1);
      return saveBase64(
        name,
        mime,
        isBase64 ? payload : btoa(unescape(encodeURIComponent(decodeURIComponent(payload)))),
      );
    }

    fetch(href)
      .then((response) => response.blob())
      .then((blob) => saveBlob(name, blob))
      .catch(() => toast("The download could not be prepared. Try again."));
    return true;
  }

  // The web app saves CSV and backup files with a detached <a download> and
  // anchor.click(). WebView does not send blob: downloads to DownloadListener,
  // so intercept that call before the browser ignores it.
  const nativeAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function patchedAnchorClick() {
    if (handleDownload(this)) return;
    return nativeAnchorClick.apply(this, arguments);
  };

  // Also catch anchors that are added to the page and clicked directly.
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target;
      const anchor = target && target.closest ? target.closest("a[download]") : null;
      if (anchor && handleDownload(anchor)) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );

  // window.print() is a no-op in a plain WebView. Hand it to Android's print
  // service: the owner gets the system dialog and can print or save as PDF.
  const nativePrint = typeof window.print === "function" ? window.print.bind(window) : null;
  window.print = function patchedPrint() {
    if (native && typeof native.printPage === "function") {
      try {
        native.printPage();
        return;
      } catch (error) {
        // Fall back to the browser behaviour below.
      }
    }
    if (nativePrint) nativePrint();
  };

  // Small, side-effect-free marker for diagnostics and automated checks.
  window.__merchantAndroidBridge = {
    barcodeDetector: typeof window.BarcodeDetector === "function",
    native: Boolean(native),
  };
}
