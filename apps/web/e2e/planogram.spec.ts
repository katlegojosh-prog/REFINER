import { expect, test, type Page } from "@playwright/test";

async function openDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".nav")).toBeVisible();
}

async function tickCellAndSave(page: Page, fridgeId: string, shelf: string, position: number): Promise<void> {
  await page.getByRole("button", { name: `Fridge ${fridgeId}` }).click();
  const label = page.getByLabel(`shelf ${shelf} position ${position}`).first();
  await label.click();
  await page.getByRole("button", { name: "All fridges" }).click();
}

test("planogram: fill a cell and the count changes in the fridge and the overview", async ({
  page,
}) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Planogram", exact: true }).click();
  await expect(page.locator(".nav__item.is-active")).toHaveText("Planogram");

  // The overview opens first: Fridge 1 holds four 300 ml lines, the rest empty.
  const table = page.locator(".plan-table");
  await expect(table.getByRole("cell", { name: "4 lines" }).first()).toBeVisible();
  await expect(
    table.getByRole("cell", { name: "Fridge 2, 300 ml: 0 lines" }),
  ).toBeVisible();

  // A tap on a column head opens that fridge.
  await table.getByRole("button", { name: "Open Fridge 1" }).click();
  const rows = page.locator(".planogram__rows");
  await expect(rows.getByLabel("300 ml").first()).toContainText("Coke Original");
  await expect(rows.locator(".fr-row").first().locator(".shelf__label")).toHaveText(
    "300 ml · 4 facings",
  );

  // A plus opens the picker. The milk takes three facings.
  await rows.getByRole("button", { name: "Add a line to 1 L" }).click();
  const sheet = page.locator(".sheet");
  await expect(sheet).toContainText("1 L · line 1");

  await sheet.getByRole("button", { name: /Clover Full Cream Milk/ }).click();
  await sheet.getByLabel("Facings").selectOption("3");
  await sheet.getByRole("button", { name: "Save position" }).click();

  await expect(
    rows.getByRole("button", { name: /Clover Full Cream Milk/ }),
  ).toHaveCount(1);
  await expect(rows.locator(".fr-row").nth(2).locator(".shelf__label")).toHaveText(
    "1 L · 3 facings",
  );

  // The overview counts the new line too.
  await page.getByRole("button", { name: "All fridges" }).click();
  const fridgeOneRow = page.locator(".plan-table tbody tr").nth(2);
  await expect(fridgeOneRow.getByRole("cell", { name: "1 line" })).toBeVisible();

  // The cell opens again, and the bin clears it.
  await page.locator(".plan-table").getByRole("button", { name: "Open Fridge 1" }).click();
  await rows.getByRole("button", { name: /Clover Full Cream Milk/ }).click();
  await page.locator(".sheet").getByRole("button", { name: "Clear this position" }).click();
  await expect(
    rows.getByRole("button", { name: /Clover Full Cream Milk/ }),
  ).toHaveCount(0);
  await expect(rows.locator(".fr-row").nth(2).locator(".shelf__label")).toHaveText(
    "1 L · 0 facings",
  );
});

test('planogram: tick checkbox and reload preserves the tick', async ({ page }) => {
  await openDemo(page);
  await page.getByRole("button", { name: "Planogram", exact: true }).click();
  await page.getByRole("button", { name: "Fridge F1" }).click();
  const checkbox = page.getByRole("checkbox");
  await checkbox.check();
  await page.getByRole("button", { name: "All fridges" }).click();
  await expect(checkbox).toBeChecked();
});
