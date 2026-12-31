# The Merchant — Android shell

Capacitor wrapper around the live web app at
**https://refiner-m2be.vercel.app**. The web app in `apps/web` is not changed
and is not copied into the APK. The shell loads the live site, so web updates
go live in the app without a new APK.

| Item | Value |
| --- | --- |
| App name | The Merchant |
| App id | `com.sediba.themerchant` |
| Min Android | 7.0 (API 24) |
| Target SDK | 36 |
| Version | 1.0 (1) |
| Live site | `https://refiner-m2be.vercel.app` |
| Icon / splash | Navy `#0B1F3A` with a gold `M` (no image logo exists in the repo) |

## What the shell adds

The live site expects browser features that a plain WebView does not give it.
`MainActivity` supplies them without touching `apps/web`:

- **Camera scanner.** Capacitor's chrome client handles the Android camera
  permission. Android System WebView has no `BarcodeDetector`, so the APK
  injects `bridge/merchant-bridge.js` after each page load. It installs a
  `BarcodeDetector` implementation using the free pure-JS ZXing decoder and
  the existing `<video>` frame. The site's own `scanner.ts` stays unchanged.
- **Downloads.** CSV exports and JSON backups use `<a download>` with a `blob:`
  URL. The bridge catches those clicks, converts the file to base64, and calls
  `MerchantAndroid.saveFile`. Files go to `Downloads/The Merchant/` using
  MediaStore on Android 10+ and the public Downloads folder on Android 7-9.
- **File reads.** Backup restore uses the normal Android file picker through
  Capacitor's `onShowFileChooser`.
- **Printing.** `window.print()` is redirected to Android's print service.
  Printing and "Save as PDF" both work from the system dialog.
- **Pop-ups.** `target=_blank` / `window.open` links are caught in
  `onCreateWindow` and opened in the main WebView so the sign-in session is
  shared. Links to other HTTPS sites open in the phone's browser.
- **Security.** HTTPS only, `usesCleartextTraffic=false`, mixed content never,
  network security config with system trust anchors, no cloud backup, and
  navigation is limited to `refiner-m2be.vercel.app`.

Manifest permissions: `CAMERA`, `INTERNET`, `ACCESS_NETWORK_STATE`,
`READ_EXTERNAL_STORAGE` (max SDK 32), `WRITE_EXTERNAL_STORAGE` (max SDK 28).
Camera hardware is not required.

## Build

Needs Node 22+, JDK 21 and Android SDK platform 36 + build-tools 36.0.0.

```bash
cd mobile
npm install
npm run cap:sync
cd android
./gradlew assembleDebug      # debug APK
./gradlew assembleRelease    # signed release APK if android/keystore.properties exists
```

`npm run assets:generate` rebuilds the icon and splash sources. It is only
needed when the artwork changes.

### Signing

The release build reads `android/keystore.properties` (gitignored):

```properties
storeFile=/absolute/path/the-merchant-release.keystore
storePassword=...
keyAlias=themerchant
keyPassword=...
```

When the properties file is absent, `assembleRelease` falls back to the debug
key so the APK still installs for testing. **Never commit the keystore or its
passwords.** The release keystore for version 1.0 and its password are kept
outside this public repo in the chat workspace's `private/` folder.

### GitHub Actions

`.github/workflows/android-release.yml` builds a signed release APK by hand
(`workflow_dispatch`). Add these repository secrets before running it:

- `THEMERCHANT_KEYSTORE_BASE64`: base64 of the release keystore
- `THEMERCHANT_STORE_PASSWORD`
- `THEMERCHANT_KEY_ALIAS` (`themerchant`)
- `THEMERCHANT_KEY_PASSWORD`

## Install on the phone (Android 7+)

1. Copy `The-Merchant-1.0-release.apk` to the phone.
2. Tap the file in Downloads/Files. If Android blocks it, allow "Install unknown
   apps" for the browser or Files app, then tap Install.
3. If Play Protect shows a warning, tap **More details → Install anyway**
   (this is a direct install, not a Play Store release).
4. Open The Merchant, allow **Camera** when asked, and sign in with the shop
   account. On Android 7-9, allow **Storage** when saving the first download.
5. The first load needs the internet. If the page stays blank, update
   **Android System WebView** in the Play Store and reopen the app.

Downloads are saved to **Downloads/The Merchant**. The print buttons open the
Android print dialog, where "Save as PDF" is available.

## Signing-key decision

The repository `katlegojx/merchant-motion-lab` is public. Putting the keystore
or passwords in it would expose them, so they are not in git. If the owner
wants CI builds from GitHub later, add the keystore as base64 and both
passwords as GitHub Actions Secrets, and add a workflow that writes
`android/keystore.properties` only on the runner.
