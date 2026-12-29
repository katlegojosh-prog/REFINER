import { expect, test, type Page } from "@playwright/test";

async function openDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".nav")).toBeVisible();
}

async function openTab(page: Page, name: string): Promise<void> {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.locator(".nav__item.is-active")).toHaveText(name);
}

test("dates: a chip sets the date, the tag changes and the weekly save count goes up", async ({
  page,
}) => {
  await openDemo(page);
  await openTab(page, "Stock");

  const row = page.locator("tbody tr", { hasText: "Clover Full Cream Milk" });
  await expect(row.locator(".pill")).toHaveText("TOMORROW");

  // The row panel holds the date chips.
  await row
    .getByRole("button", { name: "Clover Full Cream Milk", exact: true })
    .click();

  const sheet = page.locator(".sheet");
  await expect(sheet).toContainText("Use the date on the case.");
  await sheet.getByRole("button", { name: "Today" }).click();
  await expect(sheet.locator(".dateline")).toHaveText("Expires 11 Dec");
  await sheet.getByRole("button", { name: "Save count" }).click();

  // The tag tells the truth: today is a day to check.
  await expect(page.locator(".sheet")).toHaveCount(0);
  await expect(row.locator(".pill")).toHaveText("Check today");

  // The save is counted in Settings.
  await openTab(page, "Settings");
  await expect(page.locator(".savedline")).toContainText(
    "Counts saved this week: 1",
  );

  // "Not sure" removes the date and shows a grey tag, never a red one.
  await openTab(page, "Stock");
  await row
    .getByRole("button", { name: "Clover Full Cream Milk", exact: true })
    .click();
  await page.locator(".sheet").getByRole("button", { name: "Not sure" }).click();
  await page.locator(".sheet").getByRole("button", { name: "Save count" }).click();

  await expect(row.locator(".pill")).toHaveText("Date missing");
  await expect(row.locator(".pill--muted")).toHaveCount(1);
  await expect(row.locator(".pill--danger")).toHaveCount(0);
  await expect(row.getByRole("button", { name: "Check" })).toHaveCount(1);
});