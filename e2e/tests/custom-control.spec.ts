import { expect, test } from "@playwright/test";

test("a custom control takes focus and clears its error, even for zero", async ({ page }) => {
  await page.goto("/rating");
  const slider = page.getByRole("slider", { name: "Rating" });
  const source = page.getByLabel("Source");
  const save = page.getByRole("button", { name: "Save" });
  await source.fill("bad");
  await save.click();
  await expect(slider).toBeFocused();
  await expect(slider).toHaveAccessibleDescription("Choose a rating.");
  await page.keyboard.press("0");
  await expect(slider).toHaveAttribute("aria-invalid", "false");
  await expect(page.getByText("Choose a rating.")).toHaveCount(0);

  await save.click();
  await expect(source).toBeFocused();
  // A blank optional source is saved as null.
  await source.fill("");
  await save.click();
  await expect(page.getByRole("status")).toHaveText('{"rating":0,"source":null}');
  await expect(slider).toHaveText("—");
  await expect(slider).toHaveAttribute("aria-invalid", "false");
});

test("a new value clears a server error on a custom control", async ({ page }) => {
  await page.goto("/rating");
  const slider = page.getByRole("slider", { name: "Rating" });
  await slider.press("1");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(slider).toHaveAccessibleDescription("Already rated.");
  await expect(slider).toHaveText("1");
  await expect(slider).toBeFocused();
  await page.keyboard.press("2");
  await expect(page.getByText("Already rated.")).toHaveCount(0);
});

test("a manual reset clears the rating and source together", async ({ page }) => {
  await page.goto("/rating");
  const slider = page.getByRole("slider", { name: "Rating" });
  const source = page.getByLabel("Source");
  await slider.press("7");
  await source.fill("https://example.com");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(slider).toHaveText("—");
  await expect(source).toHaveValue("");
});

test("the rating stays at 8 when the save for 7 finishes", async ({ page }) => {
  await page.goto("/rating");
  const slider = page.getByRole("slider", { name: "Rating" });
  const source = page.getByLabel("Source");
  await slider.press("7");
  await source.fill("https://example.com");
  let release!: () => void;
  const pending = new Promise<void>((resolve) => (release = resolve));
  await page.route(page.url(), async (route) => {
    await pending;
    await route.continue();
  });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await slider.press("8");
  release();
  await expect(page.getByRole("status")).toContainText('"rating":7');
  await expect(slider).toHaveText("8");
  await expect(source).toHaveValue("https://example.com");
});

test("client code can return an action result", async ({ page }) => {
  await page.goto("/rating");
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByRole("status")).toHaveText("Skipped");
});
