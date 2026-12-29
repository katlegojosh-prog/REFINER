import { expect, test, type Page } from "@playwright/test";

async function openDemo(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".nav")).toBeVisible();
}

test("lists: a category picked from the dropdown stays with the line", async ({
  page,
}) => {
  await openDemo(page);

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Product name").fill("Test Yoghurt");
  await page.getByLabel("Size").selectOption("1 L");
  await page.getByLabel("Category").selectOption("Dairy");
  await page.getByLabel("Use by date").fill("2027-03-01");
  await page.getByRole("button", { name: "Save product" }).click();

  await expect(page.locator(".alert--ok")).toContainText("Added Test Yoghurt.");
  await expect(page.locator("tbody tr", { hasText: "Test Yoghurt" })).toHaveCount(1);

  // The saved line remembers both picks, so the form shows them again.
  await page.getByRole("button", { name: "Edit Test Yoghurt" }).click();
  await expect(page.locator(".form h2")).toHaveText("Edit line");
  await expect(page.getByLabel("Category")).toHaveValue("Dairy");
  await expect(page.getByLabel("Size")).toHaveValue("1 L");
});
