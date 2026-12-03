import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The contract package is workspace source, not a built dependency. Vite must
// transform it rather than pre-bundle it, or edits to the schemas would be
// served stale.

// A cloud preview serves the app on a generated hostname. It is passed in by
// the host at start time, never committed: one name, not a wildcard.
const previewHosts = (process.env.__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter((host) => host.length > 0);

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 3007,
    strictPort: true,
    allowedHosts: previewHosts,
  },
  preview: { host: "0.0.0.0", port: 3007 },
  optimizeDeps: { exclude: ["@refiner/contract"] },
  build: {
    // The Firestore SDK alone is ~548 kB minified (146 kB gzipped) and cannot
    // be split further without lazy-loading the whole data layer. That is the
    // floor for a realtime client, so the warning is raised to just above it
    // rather than left to fire on every build.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      // Firebase is most of the bundle and changes rarely; splitting it keeps
      // the app chunk small and keeps storefront caches warm across deploys.
      output: {
        manualChunks: {
          "fb-app": ["firebase/app"],
          "fb-auth": ["firebase/auth"],
          "fb-firestore": ["firebase/firestore"],
          react: ["react", "react-dom"],
        },
      },
    },
  },
});
