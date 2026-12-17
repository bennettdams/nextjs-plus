import { expect, test } from "@playwright/test";

test("the server and client share a filter definition across navigation and reload", async ({
  page,
}) => {
  const items = page.getByRole("listitem");
  await page.goto("/todos?status=open&page=0");
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
  await expect(items).toHaveText(["Buy milk"]);

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page).toHaveURL("/todos?status=done");
  await expect(items).toHaveText(["Water the plants"]);
  await page.reload();
  await expect(page.getByRole("button", { name: "Done", pressed: true })).toBeVisible();
  await expect(items).toHaveText(["Water the plants"]);

  await page.goBack();
  await expect(page).toHaveURL("/todos?status=open&page=0");
  await expect(items).toHaveText(["Buy milk"]);
  await page.getByRole("button", { name: "All" }).click();
  await expect(page).toHaveURL("/todos");
  await expect(items).toHaveText(["Buy milk", "Water the plants"]);
});

test("server and client agree on fallbacks and keep repeated labels when clearing a page", async ({
  page,
}) => {
  const labels = "labels=home&labels=work";
  await page.goto(`/todos?status=open&page=0&${labels}`);
  const input = page.getByLabel("Go to page");
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
  await expect(input).toHaveValue("1");
  await expect(page.getByLabel("Labels")).toHaveValues(["home", "work"]);
  await expect(page.getByRole("button", { name: "Open", pressed: true })).toBeVisible();
  await input.fill("3");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page).toHaveURL(`/todos?status=open&page=3&${labels}`);
  await expect(page.getByText("Page 3")).toBeVisible();

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page).toHaveURL(`/todos?status=done&${labels}`);
  await expect(input).toHaveValue("1");
  await page.reload();
  await expect(page.getByRole("listitem")).toHaveText(["Water the plants"]);
  await page.goBack();
  await expect(page).toHaveURL(`/todos?status=open&page=3&${labels}`);
  await expect(page.getByText("Page 3")).toBeVisible();
  await expect(input).toHaveValue("3");
});

test("rejects an invalid page before navigation", async ({ page }) => {
  await page.goto("/todos?page=2");
  const historyLength = await page.evaluate(() => history.length);
  await page.getByLabel("Go to page").fill("0");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL("/todos?page=2");
  await expect(page.getByText("Page 2")).toBeVisible();
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
});

test("distinguishes an incomplete number from clearing the page", async ({ page }) => {
  await page.goto("/todos?page=2");
  const input = page.getByLabel("Go to page");
  const go = page.getByRole("button", { name: "Go", exact: true });
  await input.fill("");
  await input.pressSequentially("-");
  await expect(page.locator("input:invalid")).toBeVisible();
  await input.evaluate((element) => {
    element.addEventListener("invalid", () => element.setAttribute("data-blocked", "true"));
  });
  await go.click();
  await expect(input).toHaveAttribute("data-blocked", "true");
  await expect(page).toHaveURL("/todos?page=2");
  await input.press("Backspace");
  await go.click();
  await expect(page).toHaveURL("/todos");
});

test("a new status resets a rejected draft even when already on page one", async ({ page }) => {
  await page.goto("/todos?status=open");
  const input = page.getByLabel("Go to page");
  await input.fill("0");
  await page.getByRole("button", { name: "Go", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page).toHaveURL("/todos?status=done");
  await expect(input).toHaveValue("1");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

test("native GET submission sends one entry per selected label", async ({ page }) => {
  await page.goto("/todos?page=3&labels=home");
  await expect(page.getByRole("listitem")).toHaveText(["Buy milk"]);
  await page.getByLabel("Labels").selectOption(["home", "work"]);
  const request = page.waitForRequest((req) => req.isNavigationRequest() && req.method() === "GET");
  // Exercise the native GET fallback without invoking the hydrated submit handler.
  await page.getByLabel("Labels").evaluate((select: HTMLSelectElement) => select.form!.submit());
  expect(new URL((await request).url()).searchParams.getAll("labels")).toEqual(["home", "work"]);
  await expect(page).toHaveURL("/todos?labels=home&labels=work");
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("Page 1")).toBeVisible();
});
