import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Android shell for The Merchant.
 *
 * The web app stays where it is: this shell loads the live site in a secure
 * WebView. MainActivity adds the phone pieces a browser tab does not give us:
 * camera permission, in-app printing, file downloads and a barcode decoder for
 * WebViews that do not ship BarcodeDetector.
 */
const config: CapacitorConfig = {
  appId: "com.sediba.themerchant",
  appName: "The Merchant",
  webDir: "dist",
  server: {
    url: "https://refiner-m2be.vercel.app",
    androidScheme: "https",
    cleartext: false,
    allowNavigation: ["refiner-m2be.vercel.app"],
  },
  android: {
    allowMixedContent: false,
    backgroundColor: "#0B1F3A",
  },
};

export default config;
