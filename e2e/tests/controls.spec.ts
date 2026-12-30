import { expect, test, type Page } from "@playwright/test";

async function typeSearch(page: Page, query = "") {
  await page.clock.install({ time: new Date("2026-03-01T10:00:00Z") });
  await page.goto("/controls" + query);
  await expect(page.getByRole("main")).toBeVisible();
  await page.clock.pauseAt(new Date("2026-03-01T10:05:00Z"));
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.pathname === "/controls" &&
      request.headers().rsc &&
      !request.headers()["next-router-prefetch"]
    ) {
      url.searchParams.delete("_rsc");
      requests.push(url.search);
    }
  });
  await page.getByLabel("Search", { exact: true }).fill("milk");
  await expect(page.getByLabel("Second search")).toHaveValue("milk");
  return requests;
}

test("values keep their identity until the effective query changes", async ({ page }) => {
  await typeSearch(page);
  const remember = page.getByRole("button", { name: "Remember filters" });
  await remember.click();
  await expect(remember).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Tags").fill("home");
  await expect(remember).toHaveAttribute("aria-pressed", "false");
  await remember.click();
  await page.clock.fastForward(300);
  await page.clock.resume();
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await expect(page).toHaveURL("/controls?q=milk&tag=home");
  await expect(remember).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Hide tags" }).click();
  await expect(remember).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Push wide view" }).click();
  await expect(remember).toHaveAttribute("aria-pressed", "false");
  await remember.click();
  await page.goBack();
  await expect(remember).toHaveAttribute("aria-pressed", "false");
});

test("a shallow edit keeps the search deadline and survives the server update", async ({
  page,
}) => {
  const requests = await typeSearch(page);
  await page.clock.fastForward(100);
  await page.getByRole("button", { name: "Wide view", exact: true }).click();
  await expect(page).toHaveURL("/controls?wide=true");
  await expect(page.getByLabel("Second search")).toHaveValue("milk");
  await page.clock.fastForward(199);
  expect(requests).toEqual([]);
  await page.clock.fastForward(1);
  await expect(page).toHaveURL("/controls?q=milk&wide=true");
  await page.clock.resume();
  await expect(page.getByText('Server: {"q":"milk","tag":null,"wide":true}')).toBeVisible();
  expect(requests).toEqual(["?q=milk&wide=true"]);
});

for (const hide of ["neither", "tags", "search"]) {
  test(`two fields share one deadline with ${hide} hidden`, async ({ page }) => {
    const requests = await typeSearch(page);
    await page.clock.fastForward(200);
    await page.getByLabel("Tags").fill("home");
    if (hide !== "neither") await page.getByRole("button", { name: "Hide " + hide }).click();
    await expect(page.getByLabel("Second search")).toHaveValue(hide === "search" ? "" : "milk");
    await page.clock.fastForward(299);
    await expect(page).toHaveURL("/controls");
    expect(requests).toEqual([]);
    const query =
      hide === "tags" ? "?q=milk" : hide === "search" ? "?tag=home" : "?q=milk&tag=home";
    await page.clock.fastForward(1);
    await expect(page).toHaveURL("/controls" + query);
    await page.clock.resume();
    expect(requests).toEqual([query]);
  });
}

test("unmount cancels an input's draft without a URL change", async ({ page }) => {
  const requests = await typeSearch(page);
  await page.getByRole("button", { name: "Hide search" }).click();
  await expect(page.getByLabel("Second search")).toHaveValue("");
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await page.clock.fastForward(500);
  await page.clock.resume();
  await expect(page).toHaveURL("/controls");
  expect(requests).toEqual([]);
});

test("the most recent writer owns a shared field", async ({ page }) => {
  await typeSearch(page);
  await page.getByLabel("Second search").fill("plant");
  await page.getByRole("button", { name: "Hide search" }).click();
  await page.clock.fastForward(300);
  await page.clock.resume();
  await expect(page).toHaveURL("/controls?q=plant");
});

test("a prevented native click leaves the draft and timer intact", async ({ page }) => {
  await typeSearch(page, "?tag=a&q=foo&other=1");
  const help = page.getByRole("link", { name: "Help" });
  await expect(help).toHaveJSProperty("href", new URL("#help", page.url()).href);
  await help.click();
  await expect(page.getByLabel("Second search")).toHaveValue("milk");
  await page.clock.fastForward(300);
  await page.clock.resume();
  await expect(page).toHaveURL("/controls?q=milk&tag=a&other=1");
  await expect(help).toHaveJSProperty("href", new URL("#help", page.url()).href);
});

for (const leave of [true, false]) {
  test(`a guarded link ${leave ? "cancels" : "keeps"} the draft after confirmation`, async ({
    page,
  }) => {
    const requests = await typeSearch(page);
    page.once("dialog", (dialog) => (leave ? dialog.accept() : dialog.dismiss()));
    await page.getByRole("link", { name: "Leave" }).click();
    await page.clock.fastForward(500);
    await page.clock.resume();
    await expect(page).toHaveURL(leave ? "/todos" : "/controls?q=milk");
    expect(requests).toEqual(leave ? [] : ["?q=milk"]);
  });
}

test("shallow replace keeps selected history fields and push starts fresh", async ({ page }) => {
  await page.goto("/controls");
  const button = page.getByRole("button", { name: "Wide view", exact: true });
  await expect(button).toBeVisible();
  await page.evaluate(() =>
    history.replaceState({ selection: 42, other: "discard" }, "", location.href),
  );
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  const state = () =>
    page.evaluate(() => {
      const entry = history.state as { selection?: number; other?: string };
      return [entry.selection ?? null, entry.other ?? null];
    });
  expect(await state()).toEqual([42, null]);
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Push wide view" }).click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  expect(await state()).toEqual([null, null]);
  await page.goBack();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  expect(await state()).toEqual([42, null]);
});

test("a later shallow edit can undo a deferred display change", async ({ page }) => {
  const requests = await typeSearch(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname === "/controls" && url.searchParams.has("q"),
    async (route) => {
      await gate;
      await route.continue();
    },
  );
  const held = page.waitForRequest((request) => new URL(request.url()).searchParams.has("q"));
  await page.clock.fastForward(300);
  await held;
  await page.getByRole("button", { name: "Push wide view" }).click();
  await page.getByRole("button", { name: "Narrow view" }).click();
  await expect(page).toHaveURL("/controls");
  release();
  await page.clock.resume();
  await expect(page.getByRole("main")).toHaveAttribute("aria-busy", "false");
  await expect(page).toHaveURL("/controls?q=milk");
  expect(requests).toEqual(["?q=milk"]);
});
