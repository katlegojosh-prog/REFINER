import { expect, test, type Page } from "@playwright/test";

/** Every test starts from the sign-in screen and opens a fresh local demo. */
async function openDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".nav")).toBeVisible();
}

test("print: the tour card hides in print and comes back on screen", async ({
  page,
}) => {
  await openDemo(page);

  const tour = page.locator(".tour");
  await expect(tour).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Tour" })).toBeVisible();

  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".tour")).toBeHidden();
  await expect(page.locator(".topbar")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator(".tour")).toBeVisible();
});

test("print: the Learn card hides in print and comes back on screen", async ({
  page,
}) => {
  await openDemo(page);

  const skipTour = page.getByRole("button", { name: "Skip tour" });
  await skipTour
    .waitFor({ state: "visible", timeout: 2_000 })
    .then(() => skipTour.click())
    .catch(() => undefined);

  const lesson = page.locator(".lesson");
  await expect(lesson).toBeVisible();

  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".lesson")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator(".lesson")).toBeVisible();
});