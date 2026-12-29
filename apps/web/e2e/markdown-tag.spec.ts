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

test("tag: the row panel and the print sheet show the crossed old price", async ({
  page,
}) => {
  await openDemo(page);
  await openTab(page, "Stock");

  // Mark the line down and save the new price.
  await page
    .getByRole("button", { name: "Mark down Clover Full Cream Milk" })
    .click();
  const sheet = page.locator(".sheet");
  await sheet.getByRole("button", { name: "25% off" }).click();
  await sheet.getByRole("button", { name: "Save new price" }).click();
  await expect(page.locator(".undobar")).toContainText(
    "Marked Clover Full Cream Milk down to R16.49.",
  );
  await page.locator(".undobar__close").click();

  // A tap on the row opens the panel, which holds the on-screen tag.
  const row = page.locator("tbody tr", { hasText: "Clover Full Cream Milk" });
  await row
    .getByRole("button", { name: "Clover Full Cream Milk", exact: true })
    .click();

  const tag = page.locator(".tag-preview");
  await expect(tag).toBeVisible();
  await expect(tag.locator(".tag-preview__name")).toHaveText(
    "Clover Full Cream Milk",
  );
  await expect(tag.locator(".tag-preview__old")).toHaveText("R21.99");
  await expect(tag.locator(".tag-preview__new")).toHaveText("R16.49");
  await expect(tag.locator(".tag-preview__from")).toContainText("From ");
  await expect(tag).toContainText("Near its date. Please use first.");

  // Print tag opens the clean print page.
  await tag.getByRole("button", { name: "Print tag" }).click();
  await expect(page.locator(".tags-view")).toBeVisible();

  const printed = page.locator(".shelf-tag");
  await expect(printed).toHaveCount(1);
  await expect(printed.locator(".shelf-tag__name")).toHaveText(
    "Clover Full Cream Milk",
  );
  await expect(printed.locator("s.shelf-tag__old")).toHaveText("R21.99");
  await expect(printed.locator(".shelf-tag__new")).toHaveText("R16.49");
  await expect(printed.locator(".shelf-tag__date")).toContainText("From ");
  await expect(printed.locator(".shelf-tag__shop")).toHaveText("Sediba Express");
  await expect(page.getByRole("button", { name: "Print", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Back", exact: true })).toBeVisible();
});
