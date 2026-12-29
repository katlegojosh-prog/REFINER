import { expect, test } from "@playwright/test";

/**
 * The helper's network answer is mocked, so the test never calls the free
 * service and never depends on it being up.
 */
test("helper: the answer to a typed question appears in the sheet", async ({
  page,
}) => {
  await page.route("https://text.pollinations.ai/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        choices: [
          {
            message: {
              content: "Open Add, then scan the barcode. The form asks for a date.",
            },
          },
        ],
      }),
    });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Open local demo" }).click();
  await expect(page.locator(".nav")).toBeVisible();

  await page.getByRole("button", { name: "Ask", exact: true }).click();

  const sheet = page.locator(".sheet");
  await expect(sheet).toContainText("Ask the helper");
  await expect(sheet).toContainText(
    "Free helper. Answers can be wrong. Check before you act.",
  );

  await sheet.getByLabel("Your question").fill("How do I add milk?");
  await sheet.getByRole("button", { name: "Send" }).click();

  await expect(sheet.locator(".helper-chat__answer")).toHaveText(
    "Open Add, then scan the barcode. The form asks for a date.",
  );
});
