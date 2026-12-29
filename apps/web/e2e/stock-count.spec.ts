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

test("stock: a tap on a row, two taps on plus, Save, then a reload keeps the count", async ({
  page,
}) => {
  await openDemo(page);
  await openTab(page, "Stock");

  const row = page.locator("tbody tr", { hasText: "Clover Full Cream Milk" });
  await expect(row.locator(".qty")).toHaveText("6");

  // The quick quantity button on the row opens the count panel.
  await row
    .getByRole("button", { name: "Quick quantity Clover Full Cream Milk" })
    .click();
  const sheet = page.locator(".sheet");
  await expect(sheet).toContainText("Change the units on the shelf.");
  await expect(sheet.locator(".countbox__num")).toHaveText("6");

  // Two taps on plus: the number changes at once.
  const plus = sheet.getByRole("button", { name: "One more" });
  await plus.click();
  await plus.click();
  await expect(sheet.locator(".countbox__num")).toHaveText("8");

  await sheet.getByRole("button", { name: "Save count" }).click();

  // The panel closes, the row shows the new count, the undo bar is up.
  await expect(page.locator(".sheet")).toHaveCount(0);
  await expect(page.locator(".undobar")).toContainText("Clover Full Cream Milk");
  await expect(row.locator(".qty")).toHaveText("8");

  // The saved stock survives a page reload.
  await page.reload();
  await page.getByRole("button", { name: "Open local demo" }).click();
  await openTab(page, "Stock");
  await expect(
    page.locator("tbody tr", { hasText: "Clover Full Cream Milk" }).locator(".qty"),
  ).toHaveText("8");
});
