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

test("money: a write-off with a reason lowers the stock and lands in the report", async ({
  page,
}) => {
  await openDemo(page);

  // The expired line is the first job on Today. Its tap opens the sheet.
  await page
    .locator("tbody tr", { hasText: "Rhodes Tomato Sauce" })
    .getByRole("button", { name: "Pull" })
    .click();

  const sheet = page.locator(".sheet");
  await expect(sheet).toContainText("Pull this line");
  await expect(sheet.getByLabel("Units to pull")).toHaveValue("4");
  // 4 × R22.00 cost price, before anyone confirms.
  await expect(sheet.locator(".costbox")).toContainText("R88.00");

  await sheet.getByText("Damaged", { exact: true }).click();
  await sheet.getByRole("button", { name: "Pull 4 · R88.00" }).click();

  // Pulling the whole line removes it, and the bar offers the way back.
  await expect(page.locator(".undobar")).toContainText(
    "Wrote off 4 × Rhodes Tomato Sauce · R88.00",
  );
  await expect(page.locator("tbody tr", { hasText: "Rhodes Tomato Sauce" })).toHaveCount(0);

  await openTab(page, "Report");
  const waste = page.locator(".card", { hasText: "Waste this week" });
  await expect(waste).toContainText("R88.00");
  await expect(waste.locator(".stats--waste")).toContainText("line pulled");
  await expect(waste.locator(".waste-split")).toContainText("Damaged");
  await expect(waste.locator(".waste-list")).toContainText("Rhodes Tomato Sauce");
});

test("money: marking down changes the price and the old price stays readable", async ({
  page,
}) => {
  await openDemo(page);
  await openTab(page, "Stock");

  const row = page.locator("tbody tr", { hasText: "Clover Full Cream Milk" });
  await expect(row).toContainText("R21.99");

  await page
    .getByRole("button", { name: "Mark down Clover Full Cream Milk" })
    .click();

  const sheet = page.locator(".sheet");
  await expect(sheet).toContainText("was R21.99");
  await sheet.getByRole("button", { name: "25% off" }).click();
  await expect(sheet.getByLabel("New price")).toHaveValue("16.49");
  await sheet.getByRole("button", { name: "Save new price" }).click();

  await expect(page.locator(".undobar")).toContainText(
    "Marked Clover Full Cream Milk down to R16.49.",
  );
  await expect(row.locator(".price-now")).toHaveText("R16.49");
  // The old price is still there, struck through.
  await expect(row.locator(".price-was")).toHaveText("R21.99");
  await expect(row.locator("s.price-was")).toHaveCount(1);
});

test("money: the print view shows four tags with the new and the old price", async ({
  page,
}) => {
  await openDemo(page);
  await openTab(page, "Stock");

  const lines = [
    "Clover Full Cream Milk",
    "Albany Superior White Bread",
    "Lancewood Double Cream Yoghurt",
    "Koo Baked Beans in Tomato",
  ];

  for (const name of lines) {
    await page.getByRole("button", { name: `Mark down ${name}` }).click();
    await page
      .locator(".sheet")
      .getByRole("button", { name: "25% off" })
      .click();
    await page
      .locator(".sheet")
      .getByRole("button", { name: "Save new price" })
      .click();
    // The bar would cover the next row's buttons; close it between lines.
    await page.locator(".undobar__close").click();
    await expect(page.locator(".undobar")).toHaveCount(0);
  }

  await page.getByRole("button", { name: "Tags" }).click();

  const tags = page.locator(".shelf-tag");
  await expect(tags).toHaveCount(4);

  const clover = page.locator(".shelf-tag", { hasText: "Clover Full Cream Milk" });
  await expect(clover.locator(".shelf-tag__old")).toHaveText("R21.99");
  await expect(clover.locator(".shelf-tag__new")).toHaveText("R16.49");
  await expect(clover.locator(".shelf-tag__shop")).toHaveText("Sediba Express");

  // A4, two across and three down: the sheet has two columns and still prints.
  const columns = await page
    .locator(".tag-sheet")
    .evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length);
  expect(columns).toBe(2);

  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".topbar")).toBeHidden();
  await expect(tags).toHaveCount(4);
  await page.emulateMedia({ media: "screen" });
});
