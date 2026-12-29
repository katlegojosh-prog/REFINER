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

function chipDate(days: number): { iso: string; label: string } {
  const now = new Date();
  const target = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days),
  );
  const iso = target.toISOString().slice(0, 10);
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const [, month, day] = iso.split("-");
  return {
    iso,
    label: `${String(Number(day))} ${months[Number(month) - 1] ?? "?"}`,
  };
}

test("fast add: blank name shows an error and writes no row", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Add");

  await page.getByRole("button", { name: "Save product" }).click();

  await expect(page.locator(".form .alert--error")).toContainText(
    "Give the product a name.",
  );
  await expect(page.locator(".nav__item.is-active")).toHaveText("Add");

  await openTab(page, "Stock");
  await expect(page.locator("tbody tr")).toHaveCount(8);
});

test("fast add: units and expiry chip save with no photo", async ({ page }) => {
  await openDemo(page);
  await openTab(page, "Add");

  const date = chipDate(7);
  await page.getByLabel("Product name").fill("Test Rusks");
  await page.getByLabel("Size").selectOption("1 L");
  await page.getByLabel("Category").selectOption("Bakery");
  await page.getByLabel("Units").fill("4");
  await page.getByLabel("Shelf price").fill("15");
  await page.getByRole("button", { name: "+7 days" }).click();
  await expect(page.getByLabel("Use by date")).toHaveValue(date.iso);

  await page.getByRole("button", { name: "Save product" }).click();

  await expect(page.locator(".alert--ok")).toContainText("Added Test Rusks.");
  await expect(page.locator(".nav__item.is-active")).toHaveText("Stock");
  const row = page.locator("tbody tr", { hasText: "Test Rusks" });
  await expect(row).toHaveCount(1);
  await expect(row.locator(".qty")).toHaveText("4");
  await expect(row.locator('[data-label="Use by date"]')).toContainText(
    date.label,
  );
});
