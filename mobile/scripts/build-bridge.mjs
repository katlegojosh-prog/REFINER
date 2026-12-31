// Bundle the JavaScript that MainActivity injects into the live page.
// It is copied into android/app/src/main/assets so the APK carries it offline.
import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "bridge", "merchant-bridge.js");
const assets = join(root, "android", "app", "src", "main", "assets");

await mkdir(dirname(out), { recursive: true });
await build({
  entryPoints: [join(root, "bridge-src", "index.js")],
  bundle: true,
  format: "iife",
  // Android 7 phones may still have an older System WebView. Target ES2015
  // syntax so the polyfill still runs there after a Play Store WebView update.
  target: ["es2015"],
  minify: true,
  legalComments: "none",
  outfile: out,
  logLevel: "info",
});

await mkdir(assets, { recursive: true });
await copyFile(out, join(assets, "merchant-bridge.js"));
console.log("bridge copied to android assets");
