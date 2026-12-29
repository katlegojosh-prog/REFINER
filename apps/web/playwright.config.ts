import { defineConfig, devices } from "@playwright/test";

/**
 * One browser test per shop job. The tests drive the local demo adapter, so
 * they need no Firebase project and no camera: the scan test installs a fake
 * decoder and a canvas stream before the app loads.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    permissions: ["clipboard-read", "clipboard-write"],
    trace: "off",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "npm run dev -- --port 4173 --strictPort --host 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
