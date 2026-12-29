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

test("check: walk one fridge, mark full, gap and wrong, save and read the history", async ({
  page,
}) => {
  await openDemo(page);
  await openTab(page, "Planogram");

  await page.getByRole("button", { name: "Start shelf check" }).click();
  const sheet = page.locator(".sheet");
  await expect(sheet).toContainText("Fridge 1 of 8");
  await expect(sheet.locator(".check-cell__row")).toContainText("300 ml · P1");
  await expect(sheet.locator(".check-cell__name")).toHaveText("Coke Original");

  // Three marks, each one tap.
  await sheet.getByRole("button", { name: "Full", exact: true }).click();
  await expect(sheet.locator(".check-cell__row")).toContainText("300 ml · P2");
  await sheet.getByRole("button", { name: "Gap", exact: true }).click();
  await expect(sheet.locator(".check-cell__row")).toContainText("300 ml · P3");
  await sheet.getByRole("button", { name: "Wrong place" }).click();
  await sheet.getByRole("button", { name: "Wrong product" }).click();
  await expect(sheet.locator(".check-cell__row")).toContainText("300 ml · P4");

  // Walk the rest of the cells with Skip until the summary shows.
  await page.evaluate(async () => {
    for (let left = 0; left < 250; left += 1) {
      if (document.querySelector(".checksum")) break;
      const skip = document.querySelector(".sheet .check-skip");
      if (!skip) break;
      (skip as HTMLElement).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });

  await expect(sheet).toContainText("Save check");
  await expect(sheet.locator(".checksum")).toContainText("1 full · 1 gap · 1 wrong");
  await sheet.getByRole("button", { name: "Save check" }).click();

  // The last check line is under the button.
  const last = page.locator(".planogram__lastcheck");
  await expect(last).toContainText("Last check:");
  await expect(last).toContainText("by Local demo");
  await expect(last).toContainText("1 gap");

  // A tap opens the history.
  await last.getByRole("button").click();
  const history = page.locator(".sheet");
  await expect(history).toContainText("Shelf check history");
  await expect(history).toContainText("Local demo");
  await expect(history).toContainText("1 full · 1 gap · 1 wrong");
});
