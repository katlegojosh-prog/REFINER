import { expect, test, type Page } from "@playwright/test";

async function openDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".nav")).toBeVisible();
}

async function openTab(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.locator(".nav__item.is-active")).toHaveText(name);
}

test("shift: three jobs at the top, a tick moves the count", async ({ page }) => {
  await openDemo(page);

  // One line with no date, so every job has work to do.
  await openTab(page, "Stock");
  const row = page.locator("tbody tr", { hasText: "Clover Full Cream Milk" });
  await row
    .getByRole("button", { name: "Clover Full Cream Milk", exact: true })
    .click();
  await page.locator(".sheet").getByRole("button", { name: "Not sure" }).click();
  await page.locator(".sheet").getByRole("button", { name: "Save count" }).click();
  await expect(page.locator(".sheet")).toHaveCount(0);

  await openTab(page, "Today");
  const card = page.locator(".shift");
  await expect(card.getByRole("heading", { name: "This shift" })).toBeVisible();
  await expect(card).toContainText("0 of 3 done");

  await expect(card).toContainText("Rotate stock");
  await expect(card).toContainText("Oldest dates to the front");
  await expect(card).toContainText("Check dates");
  await expect(card).toContainText("1 row needs a date.");
  await expect(card).toContainText("Fill gaps");

  // Tick the first job with its big target.
  await card.getByRole("checkbox", { name: "Done: Rotate stock" }).check();
  await expect(card).toContainText("1 of 3 done");

  // The tick is kept with its time, so it survives a reload today.
  await page.reload();
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".shift")).toContainText("1 of 3 done");
  await expect(
    page.locator(".shift").getByRole("checkbox", { name: "Done: Rotate stock" }),
  ).toBeChecked();
});
