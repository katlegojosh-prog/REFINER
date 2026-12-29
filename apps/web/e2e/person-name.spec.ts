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

test("name: a saved name shows on the next shelf check", async ({ page }) => {
  await openDemo(page);

  // Settings, People: type the name once.
  await openTab(page, "Settings");
  const people = page.locator(".group", { hasText: "People" });
  await expect(people).toContainText("This name shows on every check and count.");
  await expect(people).toContainText("Signed in as");
  await people.getByRole("button", { name: "Edit" }).click();
  await people.getByLabel("Your name").fill("Katlego");
  await people.getByRole("button", { name: "Save", exact: true }).click();
  await expect(people).toContainText("Katlego");

  // Planogram: a full check, saved with the name.
  await openTab(page, "Planogram");
  await page.getByRole("button", { name: "Start shelf check" }).click();
  const sheet = page.locator(".sheet");
  await sheet.getByRole("button", { name: "Full", exact: true }).click();

  await page.evaluate(async () => {
    for (let left = 0; left < 250; left += 1) {
      if (document.querySelector(".checksum")) break;
      const skip = document.querySelector(".sheet .check-skip");
      if (!skip) break;
      (skip as HTMLElement).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  });

  await sheet.getByRole("button", { name: "Save check" }).click();
  await expect(page.locator(".planogram__lastcheck")).toContainText(
    "Katlego (Local demo)",
  );

  // The history carries the same person.
  await page.locator(".planogram__lastcheck button").click();
  await expect(page.locator(".checkhistory")).toContainText(
    "Katlego (Local demo)",
  );
});
