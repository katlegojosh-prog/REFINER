import { defineConfig } from "vitest/config";

/**
 * Unit tests only. The browser tests in `e2e/` run under Playwright
 * (`npm run test:e2e`) and would fail if vitest tried to collect them.
 */
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "api/**/*.test.ts"],
  },
});
