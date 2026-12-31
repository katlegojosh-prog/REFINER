import { expect, test, type Page } from "@playwright/test";

type CameraStubOptions = {
  /** The code the fake decoder returns, or null to keep looking. */
  code?: string | null;
  deny?: boolean;
  /** Delay the camera stream resolve, to close the pop-up while starting. */
  delayMs?: number;
};

type StubWindow = {
  __scanCode?: string | null;
  __trackStops?: number;
  __started?: number;
  __failCamera?: boolean;
  __delayMs?: number;
  __streamReady?: boolean;
};

/** A fake camera stream (real canvas tracks) and a fake BarcodeDetector. */
async function stubCamera(
  page: Page,
  options: CameraStubOptions = {},
): Promise<void> {
  await page.addInitScript((opts: CameraStubOptions) => {
    const w = window as unknown as StubWindow;
    w.__scanCode = opts.code ?? null;
    w.__trackStops = 0;
    w.__started = 0;
    w.__failCamera = opts.deny ?? false;
    w.__delayMs = opts.delayMs ?? 0;
    w.__streamReady = false;

    (window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class {
      async detect(): Promise<{ rawValue: string }[]> {
        const code = (window as unknown as StubWindow).__scanCode;
        return code ? [{ rawValue: code }] : [];
      }
    };

    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: async () => {
          w.__started = (w.__started ?? 0) + 1;
          if (w.__delayMs) {
            await new Promise((resolve) => setTimeout(resolve, w.__delayMs));
          }
          if (w.__failCamera) {
            throw new DOMException("Permission denied", "NotAllowedError");
          }
          const stream = canvas.captureStream(10);
          w.__streamReady = true;
          for (const track of stream.getTracks()) {
            const original = track.stop.bind(track);
            track.stop = () => {
              w.__trackStops = (w.__trackStops ?? 0) + 1;
              original();
            };
          }
          return stream;
        },
      },
    });
  }, options);
}

async function openDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".nav")).toBeVisible();
  // The first-run tour is its own dialog; close it so it does not cover the form.
  const skipTour = page.getByRole("button", { name: "Skip tour" });
  await skipTour
    .waitFor({ state: "visible", timeout: 2_000 })
    .then(() => skipTour.click())
    .catch(() => undefined);
}

async function openTab(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.locator(".nav__item.is-active")).toHaveText(name);
}

function barcodeInput(page: Page) {
  return page.locator('.form input[placeholder="6001240100011"]');
}

async function trackStops(page: Page): Promise<number> {
  return page.evaluate(
    () => ((window as unknown as StubWindow).__trackStops ?? 0),
  );
}

test.describe("scan pop-up", () => {
  test("Scan opens the pop-up, the camera starts alone, and Close stops the tracks", async ({
    page,
  }) => {
    await stubCamera(page, { code: null });
    await openDemo(page);
    await openTab(page, "Add");

    await barcodeInput(page).focus();
    await page.getByRole("button", { name: "Scan a barcode" }).click();

    const dialog = page.getByRole("dialog", { name: "Scan barcode" });
    await expect(dialog).toBeVisible();
    await expect(page.locator(".scanner__stage.is-live")).toBeVisible({
      timeout: 15_000,
    });
    await expect(dialog.locator("video")).toBeVisible();

    // No second tap: one getUserMedia call, focus on Close, page locked.
    await expect
      .poll(() => page.evaluate(() => (window as unknown as StubWindow).__started))
      .toBe(1);
    await expect(
      page.getByRole("button", { name: "Close scanner" }),
    ).toBeFocused();
    await expect(page.locator("body")).toHaveClass(/is-sheet/);
    await expect(barcodeInput(page)).not.toBeFocused();

    await page.getByRole("button", { name: "Close scanner" }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect.poll(() => trackStops(page)).toBeGreaterThan(0);
    await expect(page.locator("body")).not.toHaveClass(/is-sheet/);
    // Focus returns to the Scan button that opened the pop-up.
    await expect(
      page.getByRole("button", { name: "Scan a barcode" }),
    ).toBeFocused();
  });

  test("Close during camera start releases the late stream", async ({ page }) => {
    await stubCamera(page, { code: null, delayMs: 400 });
    await openDemo(page);
    await openTab(page, "Add");

    await page.getByRole("button", { name: "Scan a barcode" }).click();
    await expect(page.getByRole("dialog", { name: "Scan barcode" })).toBeVisible();
    await expect(page.getByText("Starting the camera…")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Starting…" }),
    ).toBeDisabled();

    await page.getByRole("button", { name: "Close scanner" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await expect.poll(() => trackStops(page), { timeout: 5_000 }).toBeGreaterThan(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveClass(/is-sheet/);
  });

  test("camera denied shows the message inside the pop-up", async ({ page }) => {
    await stubCamera(page, { deny: true });
    await openDemo(page);
    await openTab(page, "Add");

    await page.getByRole("button", { name: "Scan a barcode" }).click();
    const dialog = page.getByRole("dialog", { name: "Scan barcode" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Camera permission was refused", {
      timeout: 10_000,
    });
    await expect(page.getByText("Type the digits in the barcode field.")).toBeVisible();

    await page.getByRole("button", { name: "Close scanner" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("a new code closes the pop-up and fills the barcode field", async ({
    page,
  }) => {
    await stubCamera(page, { code: "6001240100097" });
    await openDemo(page);
    await openTab(page, "Add");

    await page.getByRole("button", { name: "Scan a barcode" }).click();
    await expect(barcodeInput(page)).toHaveValue("6001240100097", {
      timeout: 15_000,
    });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".existing-sheet")).toHaveCount(0);
    await expect(page.locator(".alert--warn")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveClass(/is-sheet/);
    await expect.poll(() => trackStops(page)).toBeGreaterThan(0);
  });

  test("Escape closes the pop-up and Tab stays inside the panel", async ({
    page,
  }) => {
    await stubCamera(page, { code: null });
    await openDemo(page);
    await openTab(page, "Add");

    await page.getByRole("button", { name: "Scan a barcode" }).click();
    const dialog = page.getByRole("dialog", { name: "Scan barcode" });
    await expect(dialog).toBeVisible();
    await expect(page.getByRole("button", { name: "Close scanner" })).toBeFocused();

    // Wait until the fake camera stream exists before closing the scanner.
    await page.waitForFunction(() => (window as any).__streamReady === true);

    // Tab moves to a control inside the dialog, then wraps within it.
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => {
      const panel = document.querySelector(".scan-sheet .sheet__panel");
      return panel?.contains(document.activeElement) ?? false;
    });
    expect(inside).toBe(true);

    await page.keyboard.press("Shift+Tab");
    expect(
      await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
    ).toBe("Close scanner");

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("body")).not.toHaveClass(/is-sheet/);
    await expect(
      page.getByRole("button", { name: "Scan a barcode" }),
    ).toBeFocused();
    await expect.poll(() => trackStops(page)).toBeGreaterThan(0);
  });
});

test.describe("existing product pop-up", () => {
  test("scanning an existing code closes the scan pop-up, shows details, and Add as a second line keeps the form", async ({
    page,
  }) => {
    await stubCamera(page, { code: "6001240100011" });
    await openDemo(page);
    await openTab(page, "Add");
    await page.getByLabel("Units").fill("2");

    await page.getByRole("button", { name: "Scan a barcode" }).click();

    const details = page.getByRole("dialog", { name: "Already in stock" });
    await expect(details).toBeVisible({ timeout: 15_000 });
    // Only one pop-up is mounted: the scan pop-up is gone and its tracks stop.
    await expect(page.getByRole("dialog", { name: "Scan barcode" })).toHaveCount(0);
    await expect.poll(() => trackStops(page)).toBeGreaterThan(0);

    await expect(details).toContainText("Clover Full Cream Milk");
    await expect(details).toContainText("1L");
    await expect(details).toContainText("Dairy");
    await expect(details).toContainText("6001240100011");
    await expect(details).toContainText("Qty in stock");
    await expect(details).toContainText("Use by");
    await expect(details).toContainText("Cost price");
    await expect(details).toContainText("Shelf price");
    await expect(details).toContainText(
      "Merge the quantity into that line and it becomes 8 in stock",
    );
    await expect(
      details.getByRole("button", { name: "Merge 2 into that line" }),
    ).toBeVisible();
    await expect(
      details.getByRole("button", { name: "Add as a second line" }),
    ).toBeVisible();
    await expect(details.locator("body")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Close stock details" })).toBeFocused();
    await expect(page.locator("body")).toHaveClass(/is-sheet/);

    await details.getByRole("button", { name: "Add as a second line" }).click();

    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(barcodeInput(page)).toHaveValue("6001240100011");
    await expect(page.getByLabel("Units")).toHaveValue("2");
    await expect(page.locator(".alert--warn")).toBeVisible();
    await expect(page.locator("body")).not.toHaveClass(/is-sheet/);
    await expect(barcodeInput(page)).toBeFocused();

    // The same barcode scanned again opens the same details pop-up.
    await page.getByRole("button", { name: "Scan a barcode" }).click();
    await expect(page.getByRole("dialog", { name: "Already in stock" })).toBeVisible({
      timeout: 15_000,
    });
  });

  test("Merge calls mergeInto and closes the pop-up on success", async ({
    page,
  }) => {
    await stubCamera(page, { code: "6001240100011" });
    await openDemo(page);
    await openTab(page, "Add");
    await page.getByLabel("Units").fill("2");

    await page.getByRole("button", { name: "Scan a barcode" }).click();
    const details = page.getByRole("dialog", { name: "Already in stock" });
    await expect(details).toBeVisible({ timeout: 15_000 });

    await details.getByRole("button", { name: "Merge 2 into that line" }).click();

    await expect(page.locator(".undobar")).toContainText(
      "Merged 2 into Clover Full Cream Milk (8 in stock).",
    );
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const row = page.locator("tbody tr", { hasText: "Clover Full Cream Milk" });
    await expect(row.locator(".qty")).toHaveText("8");
    await expect(page.locator("body")).not.toHaveClass(/is-sheet/);
  });

  test("Close dismisses details without saving, Escape and backdrop close it only", async ({
    page,
  }) => {
    await stubCamera(page, { code: "6001240100011" });
    await openDemo(page);
    await openTab(page, "Add");
    await page.getByLabel("Units").fill("2");

    await page.getByRole("button", { name: "Scan a barcode" }).click();
    const details = page.getByRole("dialog", { name: "Already in stock" });
    await expect(details).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: "Close stock details" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    // Nothing was saved or merged; the inline warning for the code stays.
    await expect(page.locator(".undobar")).toHaveCount(0);
    await expect(page.locator(".alert--warn")).toBeVisible();
    await expect(page.locator("body")).not.toHaveClass(/is-sheet/);

    // Escape closes the pop-up only and keeps the form.
    await page.getByRole("button", { name: "Scan a barcode" }).click();
    await expect(details).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(barcodeInput(page)).toHaveValue("6001240100011");
    await expect(page.locator("body")).not.toHaveClass(/is-sheet/);

    // Backdrop click closes the pop-up only.
    await page.getByRole("button", { name: "Scan a barcode" }).click();
    await expect(details).toBeVisible({ timeout: 15_000 });
    await page.locator(".existing-sheet .sheet__backdrop").click({ position: { x: 5, y: 5 } });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".alert--warn")).toBeVisible();
    await expect(page.locator("body")).not.toHaveClass(/is-sheet/);
  });

  test("editing a line: scan fills the field with no details pop-up", async ({
    page,
  }) => {
    await stubCamera(page, { code: "6001240100011" });
    await openDemo(page);
    await openTab(page, "Stock");
    await page.getByRole("button", { name: "Edit Clover Full Cream Milk" }).click();
    await expect(page.locator(".form h2")).toHaveText("Edit line");

    await barcodeInput(page).fill("");
    await page.getByRole("button", { name: "Scan", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Scan barcode" })).toBeVisible();
    await expect(barcodeInput(page)).toHaveValue("6001240100011", {
      timeout: 15_000,
    });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".existing-sheet")).toHaveCount(0);
  });
});
