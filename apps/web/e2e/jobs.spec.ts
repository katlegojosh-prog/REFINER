import { expect, test, type Page } from "@playwright/test";

/** Every test starts from the sign-in screen and opens a fresh local demo. */
async function openDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".nav")).toBeVisible();
}

async function openTab(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.locator(".nav__item.is-active")).toHaveText(name);
}

test("job: add an item to the shelf", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Add");

  await page.getByLabel("Barcode").fill("6009990001111");
  await page.getByLabel("Product name").fill("Test Rusks");
  await page.getByLabel("Size").selectOption("1 L");
  await page.getByLabel("Units").fill("4");
  await page.getByLabel("Cost price").fill("10");
  await page.getByLabel("Shelf price").fill("15");
  await page.getByLabel("Use by date").fill("2027-01-15");
  await page.getByRole("button", { name: "Save product" }).click();

  await expect(page.locator(".alert--ok")).toContainText("Added Test Rusks.");
  await expect(page.locator(".nav__item.is-active")).toHaveText("Stock");
  await expect(page.locator("tbody tr", { hasText: "Test Rusks" })).toHaveCount(1);
});

test("job: scan a barcode into the form", async ({ page }) => {
  // A real canvas stream stands in for the camera, and a fake decoder answers
  // with one code, so the scan runs through the app's own loop.
  await page.addInitScript(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const stream = canvas.captureStream(10);

    (window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class {
      async detect(): Promise<{ rawValue: string }[]> {
        return [{ rawValue: "6001240100097" }];
      }
    };

    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: async () => stream },
    });
  });

  await openDemo(page);
  await openTab(page, "Add");
  // The scan action at the bottom of the form opens the pop-up; the camera
  // starts by itself and the pop-up closes when the code lands.
  await page.getByRole("button", { name: "Scan a barcode" }).click();

  await expect(page.locator(".form input").first()).toHaveValue(
    "6001240100097",
    { timeout: 15_000 },
  );
});

test("job: edit an item", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Stock");

  await page.getByRole("button", { name: "Edit Clover Full Cream Milk" }).click();
  await expect(page.locator(".form h2")).toHaveText("Edit line");

  await page.getByLabel("Units").fill("9");
  await page.getByRole("button", { name: "Save product" }).click();

  // Editing is undoable now, so the news is on the undo bar.
  await expect(page.locator(".undobar")).toContainText(
    "Updated Clover Full Cream Milk.",
  );
  const row = page.locator("tbody tr", { hasText: "Clover Full Cream Milk" });
  await expect(row.locator(".qty")).toHaveText("9");
});

test("job: merge a duplicate barcode", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Add");

  await page.getByLabel("Barcode").fill("6001240100011");
  await page.getByLabel("Units").fill("2");

  await expect(page.locator(".alert--warn")).toContainText(
    "already has barcode 6001240100011",
  );
  await page.getByRole("button", { name: /Merge 2 into that line/ }).click();

  await expect(page.locator(".undobar")).toContainText(
    "Merged 2 into Clover Full Cream Milk (8 in stock).",
  );
  const row = page.locator("tbody tr", { hasText: "Clover Full Cream Milk" });
  await expect(row.locator(".qty")).toHaveText("8");
});

test("job: filter and search stock", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Stock");
  const rows = page.locator("tbody tr");

  await page.getByLabel("Search stock").fill("milk");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Clover Full Cream Milk");

  await page.getByLabel("Search stock").fill("");
  await page.getByLabel("Filter stock").selectOption("expired");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Rhodes Tomato Sauce");

  await page.getByLabel("Filter stock").selectOption("low");
  await expect(page.locator(".muted.small").first()).toHaveText("2 of 8 lines shown");

  await page.getByLabel("Filter stock").selectOption("all");
  await page.getByLabel("Sort stock").selectOption("name");
  await expect(rows.first()).toContainText("Albany Superior White Bread");
});

test("job: build and copy the manager report", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Report");

  const report = page.locator("pre.report");
  await expect(report).toContainText("Sediba Express - STOCK REPORT");
  await expect(report).toContainText("LINES: 8");
  await expect(report).toContainText("EXPIRED: 1");

  await page.getByRole("button", { name: "Copy for WhatsApp" }).click();
  await expect(page.locator(".alert--ok")).toContainText("Copied to the clipboard.");
});

test("job: change the mode and scheme and see the colours change", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Settings");

  const bodyColour = () =>
    page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor);
  const previewButton = () =>
    page
      .locator(".preview__btn")
      .evaluate((el) => getComputedStyle(el).backgroundColor);

  // The default follows the phone, which this browser reports as light.
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const lightPage = await bodyColour();
  const sparButton = await previewButton();
  expect(sparButton).toBe("rgb(255, 204, 0)");

  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const darkPage = await bodyColour();
  expect(darkPage).not.toBe(lightPage);

  await page.getByRole("button", { name: "Calm blue", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "calm");
  const calmButton = await previewButton();
  expect(calmButton).toBe("rgb(156, 192, 255)");
  expect(calmButton).not.toBe(sparButton);

  // A scheme change must reach the real chrome, not only the preview. The
  // background fades for 150ms, so poll until it settles.
  await expect
    .poll(async () =>
      page
        .locator(".nav__item.is-active")
        .first()
        .evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    .toBe("rgb(156, 192, 255)");

  await page.getByRole("button", { name: "Large", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-text", "large");

  await page.getByRole("button", { name: "Compact", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-density", "compact");

  // The choices follow the person to a new screen load.
  await page.reload();
  await page.waitForSelector(".auth__card");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator("html")).toHaveAttribute("data-scheme", "calm");
});

test("job: tick a Today task and see it stay done", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Today");

  const list = page.locator(".tasks");
  await expect(list).toContainText("Rhodes Tomato Sauce");
  await page
    .getByRole("checkbox", { name: "Done: Rhodes Tomato Sauce" })
    .click();

  await expect(list).not.toContainText("Rhodes Tomato Sauce");

  // Ticked for today means ticked after a reload too.
  await page.reload();
  await page.getByRole("button", { name: "Open local demo" }).click();
  await page.waitForSelector(".nav");
  await expect(page.locator(".tasks")).not.toContainText("Rhodes Tomato Sauce");
});

test("job: undo a delete from the bar", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Stock");

  await expect(
    page.locator("tbody tr", { hasText: "Clover Full Cream Milk" }),
  ).toHaveCount(1);

  await page.getByRole("button", { name: "Delete Clover Full Cream Milk" }).click();
  await expect(page.locator(".undobar")).toContainText(
    "Deleted Clover Full Cream Milk.",
  );
  await expect(
    page.locator("tbody tr", { hasText: "Clover Full Cream Milk" }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();

  const row = page.locator("tbody tr", { hasText: "Clover Full Cream Milk" });
  await expect(row).toHaveCount(1);
  // The exact earlier state, not a blank copy.
  await expect(row.locator(".qty")).toHaveText("6");
  await expect(row).toContainText("Chilled aisle");
});

test("job: the lesson changes every three hours and not within a day", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-09T12:00:00.000Z") });
  await openDemo(page);
  await openTab(page, "Today");

  const title = () => page.locator(".lesson__title").innerText();
  const noon = await title();

  /** A reload starts at the sign-in screen; the local demo keeps its data. */
  const reopen = async () => {
    await page.reload();
    await page.getByRole("button", { name: "Open local demo" }).click();
    await page.waitForSelector(".nav");
  };

  // Same slot, 90 minutes later: the same lesson.
  await page.clock.setFixedTime(new Date("2026-12-09T13:30:00.000Z"));
  await reopen();
  expect(await title()).toBe(noon);

  // Eight slots across the same day: eight different lessons.
  const seen: string[] = [];
  for (let hour = 0; hour < 24; hour += 3) {
    await page.clock.setFixedTime(
      new Date(`2026-12-09T${String(hour).padStart(2, "0")}:00:00.000Z`),
    );
    await reopen();
    seen.push(await title());
  }
  expect(seen).toHaveLength(8);
  expect(new Set(seen).size).toBe(8);

  // The next arrow asks for another lesson; it does not spend a slot.
  const next = page.getByRole("button", { name: "Next lesson" });
  const before = await title();
  await next.click();
  await expect(page.locator(".lesson__title")).not.toHaveText(before);
});

test("job: the offline strip appears and goes away", async ({ page, context }) => {
  await openDemo(page);
  await expect(page.locator(".offline")).toHaveCount(0);

  await context.setOffline(true);
  await expect(page.locator(".offline")).toContainText("You are offline");
  await expect(page.locator(".offline")).toContainText(
    "Changes are saved on this phone",
  );

  // The app still works offline: the shelf is on this phone.
  await page.getByRole("button", { name: "Stock", exact: true }).click();
  await expect(page.locator("tbody tr").first()).toBeVisible();

  await context.setOffline(false);
  await expect(page.locator(".offline")).toHaveCount(0);
});

test("job: first run asks for the shop and lands on Add", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("merchant.demo.skipSeed", "1");
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Open local demo" }).click();

  await expect(page.locator(".setup__card")).toBeVisible();
  await page.getByPlaceholder("Sediba Express").fill("Kasi Corner");
  await page.getByLabel("Money").selectOption("USD");
  await page.getByRole("button", { name: "Create shop and add a line" }).click();

  await expect(page.locator(".nav__item.is-active")).toHaveText("Add");
  await expect(page.locator(".alert--soft")).toContainText("Add your first line");
  await expect(page.locator(".topbar h1")).toHaveText("Kasi Corner");
});

test("job: invite a team member and change the role", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Team");

  await page.getByPlaceholder("Paste the id they send you").fill("demo_new");
  await page.getByRole("button", { name: "Add to team" }).click();
  await expect(page.locator(".alert--ok")).toContainText("Added demo_new as staff.");

  await page.getByLabel("Role for demo_new").selectOption("manager");
  await expect(page.locator(".alert--ok")).toContainText(
    "demo_new is now manager.",
  );
});
