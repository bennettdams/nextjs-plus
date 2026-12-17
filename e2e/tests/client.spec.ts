import { expect, test, type Page, type Request } from "@playwright/test";

function isListRequest(request: Request) {
  return (
    new URL(request.url()).pathname === "/todos" &&
    request.headers().rsc === "1" &&
    !request.headers()["next-router-prefetch"]
  );
}

function trackRequests(page: Page) {
  const requests: URL[] = [];
  page.on("request", (request) => {
    if (isListRequest(request)) requests.push(new URL(request.url()));
  });
  return requests;
}

test("patches and reset keep repeated unknown keys and the fragment", async ({ page }) => {
  const start = "/todos?utm=x&page=3&labels=home&labels=work&utm=y#list";
  await page.goto(start);
  const done = page.getByRole("button", { name: "Done" });
  await done.click();
  const filtered = "/todos?status=done&labels=home&labels=work&utm=x&utm=y#list";
  await expect(page).toHaveURL(filtered);
  await expect(page.getByRole("listitem")).toHaveText(["Water the plants"]);
  await done.click();
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page).toHaveURL("/todos?utm=x&utm=y#list");
  await expect(page.getByLabel("Go to page")).toHaveValue("1");
  await page.goBack();
  await expect(page).toHaveURL(filtered);
  await page.goBack();
  await expect(page).toHaveURL(start);
  await page.goForward();
  await expect(page).toHaveURL(filtered);
  await expect(done).toHaveAttribute("aria-pressed", "true");
});

test("shallow push and replace change the view without requesting server results", async ({
  page,
}) => {
  await page.goto("/todos?status=open#list");
  const requests = trackRequests(page);
  const compact = page.getByRole("button", { name: "Compact view" });
  const historyLength = await page.evaluate(() => history.length);
  await compact.click();
  await expect(page).toHaveURL("/todos?compact=true&status=open#list");
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await page.goBack();
  await expect(compact).toHaveAttribute("aria-pressed", "false");
  await page.goForward();
  await expect(compact).toHaveAttribute("aria-pressed", "true");
  await compact.click();
  await expect(page).toHaveURL("/todos?status=open#list");
  await expect(page.getByRole("searchbox")).toBeVisible();
  expect(await page.evaluate(() => history.length)).toBe(historyLength + 1);
  expect(requests).toEqual([]);
});

async function startTyping(page: Page, start = "/todos?page=3") {
  await page.clock.install({ time: new Date("2026-03-01T10:00:00Z") });
  await page.goto(start);
  const input = page.getByRole("searchbox");
  await expect(input).toBeVisible();
  await page.clock.pauseAt(new Date("2026-03-01T10:05:00Z"));
  const requests = trackRequests(page);
  await input.pressSequentially("milk");
  await expect(input).toHaveValue("milk");
  await expect(page.getByLabel("Go to page")).toHaveValue("1");
  await expect(page).toHaveURL(start);
  expect(requests).toHaveLength(0);
  return requests;
}

test("erasing a draft preserves the original key order without a request", async ({ page }) => {
  const start = "/todos?utm=a&status=open&utm=b";
  const requests = await startTyping(page, start);
  await page.getByRole("searchbox").fill("");
  await page.clock.fastForward(300);
  await page.clock.resume();
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
  await expect(page).toHaveURL(start);
  expect(requests).toHaveLength(0);
});

for (const selection of ["changed", "unchanged"]) {
  test(`applying ${selection} labels submits pending text immediately and pushes once`, async ({
    page,
  }) => {
    const labels = selection === "changed" ? "work" : "home";
    const start = `/todos?status=open&page=3&labels=${labels}&utm=x&utm=y#list`;
    const requests = await startTyping(page, start);
    await page.getByLabel("Labels").selectOption("home");
    await page.getByRole("button", { name: "Apply labels" }).click();
    await expect(page).toHaveURL("/todos?status=open&labels=home&q=milk&utm=x&utm=y#list");
    await page.clock.fastForward(500);
    await page.clock.resume();
    await expect(page.getByRole("searchbox")).toHaveValue("milk");
    await expect(page.getByRole("listitem")).toHaveText(["Buy milk"]);
    expect(requests).toHaveLength(1);
    await page.goBack();
    await expect(page).toHaveURL(start);
  });
}

test("applying labels after search settles keeps unrelated keys and the fragment", async ({
  page,
}) => {
  const requests = await startTyping(page, "/todos?status=open&page=3&utm=x&utm=y#list");
  await page.clock.fastForward(300);
  await page.clock.resume();
  const searched = "/todos?status=open&q=milk&utm=x&utm=y#list";
  await expect(page).toHaveURL(searched);
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
  await page.getByLabel("Labels").selectOption("home");
  await page.getByRole("button", { name: "Apply labels" }).click();
  await expect(page).toHaveURL("/todos?status=open&labels=home&q=milk&utm=x&utm=y#list");
  expect(requests).toHaveLength(2);
  await page.goBack();
  await expect(page).toHaveURL(searched);
});

test("submitting an erased search clears the delay without navigating", async ({ page }) => {
  const start = "/todos?status=open";
  const requests = await startTyping(page, start);
  const input = page.getByRole("searchbox");
  await input.fill("");
  await input.press("Enter");
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
  await page.clock.fastForward(500);
  await page.clock.resume();
  await expect(page).toHaveURL(start);
  expect(requests).toHaveLength(0);
});

for (const trigger of ["pause", "submit", "filter"] as const) {
  test(`typing updates immediately and sends one server request on ${trigger}`, async ({
    page,
  }) => {
    const requests = await startTyping(page);
    const historyLength = await page.evaluate(() => history.length);
    if (trigger === "pause") {
      await page.clock.fastForward(299);
      expect(requests).toHaveLength(0);
      await page.clock.fastForward(1);
    }
    if (trigger === "submit") await page.getByRole("searchbox").press("Enter");
    if (trigger === "filter") await page.getByRole("button", { name: "Open" }).click();
    await expect(page).toHaveURL(
      trigger === "filter" ? "/todos?status=open&q=milk" : "/todos?q=milk",
    );
    await page.clock.fastForward(500);
    await page.clock.resume();
    await expect(page.getByRole("listitem")).toHaveText(["Buy milk"]);
    expect(requests.map((url) => url.searchParams.get("q"))).toEqual(["milk"]);
    expect(await page.evaluate(() => history.length)).toBe(
      historyLength + Number(trigger === "filter"),
    );
  });
}

for (const trigger of ["unmount", "link"] as const) {
  test(`${trigger} cancels a queued search`, async ({ page }) => {
    const requests = await startTyping(page);
    if (trigger === "unmount") {
      await page.getByRole("button", { name: "Compact view" }).click();
      await expect(page.getByRole("searchbox")).toHaveCount(0);
    } else {
      await page.getByRole("link", { name: "Buy milk" }).click();
    }
    // Advance past the debounce deadline, then let React reveal streamed content.
    await page.clock.fastForward(500);
    await page.clock.resume();
    if (trigger === "link") {
      await expect(page.getByRole("heading", { name: "Buy milk" })).toBeVisible();
    }
    expect(requests).toHaveLength(0);
    expect(page.url()).not.toContain("q=milk");
  });
}

// Keep an older response in the network until the next navigation commits.
async function holdDone(page: Page, redirect = false) {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) =>
      url.pathname === "/todos" &&
      url.searchParams.get("status") === "done" &&
      !url.searchParams.has("page"),
    async (route) => {
      if (redirect) {
        await gate;
        await route.continue({
          headers: { ...route.request().headers(), "x-test-redirect": "open" },
        });
        return;
      }
      const response = await route.fetch();
      await gate;
      await route.fulfill({ response });
    },
  );
  const held = page.waitForRequest(isListRequest);
  await page.getByRole("button", { name: "Done" }).click();
  await held;
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("button", { name: "Done" })).toHaveAttribute("aria-pressed", "true");
  return async () => {
    release();
    await page.unrouteAll({ behavior: "wait" });
  };
}

test("independent controls merge pending patches and ignore a late response", async ({ page }) => {
  await page.goto("/todos?status=open&page=2");
  const release = await holdDone(page);
  const input = page.getByLabel("Go to page");
  await expect(input).toHaveValue("1");
  await input.fill("0");
  await input.press("Enter");
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await expect(page).toHaveURL("/todos?status=open&page=2");
  await input.fill("4");
  await input.press("Enter");
  await expect(page).toHaveURL("/todos?status=done&page=4");
  await release();
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByText("Page 4")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveText(["Water the plants"]);
  await expect(page).toHaveURL("/todos?status=done&page=4");
});

test("Back supersedes a pending filter", async ({ page }) => {
  await page.goto("/todos?page=3");
  await page.getByRole("button", { name: "Open" }).click();
  await expect(page).toHaveURL("/todos?status=open");
  const release = await holdDone(page);
  await page.goBack();
  await expect(page).toHaveURL("/todos?page=3");
  await release();
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Page 3")).toBeVisible();
});

test("a link supersedes an in-flight filter and restores the list on Back", async ({ page }) => {
  await page.goto("/todos?status=open");
  const release = await holdDone(page);
  await page.getByRole("link", { name: "Buy milk" }).click();
  await expect(page.getByRole("heading", { name: "Buy milk" })).toBeVisible();
  await release();
  await expect(page).toHaveURL("/todos/Buy%20milk?status=open");
  await page.goBack();
  await expect(page.getByRole("button", { name: "Open" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
});

test("a server response during the debounce delay keeps newer edits", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-03-01T10:00:00Z") });
  await page.goto("/todos?status=open");
  const release = await holdDone(page);
  await page.clock.pauseAt(new Date("2026-03-01T10:05:00Z"));
  const input = page.getByRole("searchbox");
  await input.fill("plant");
  await release();
  await expect(page).toHaveURL("/todos?status=done");
  await expect(input).toHaveValue("plant");
  await page.clock.fastForward(300);
  await page.clock.resume();
  await expect(page).toHaveURL("/todos?status=done&q=plant");
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
});

test("reset commits a queued clear immediately and cancels its timer", async ({ page }) => {
  const requests = await startTyping(page);
  await page.getByRole("searchbox").fill("");
  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page).toHaveURL("/todos");
  await page.clock.fastForward(500);
  await page.clock.resume();
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
  expect(requests).toHaveLength(1);
  await page.goBack();
  await expect(page).toHaveURL("/todos?page=3");
});

test("a redirect back to the original URL settles only the submitted edit", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-03-01T10:00:00Z") });
  await page.goto("/todos?status=open");
  const release = await holdDone(page, true);
  await page.clock.pauseAt(new Date("2026-03-01T10:05:00Z"));
  const input = page.getByRole("searchbox");
  await input.fill("milk");
  await release();
  await expect(page.getByRole("button", { name: "Open" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL("/todos?status=open");
  await expect(input).toHaveValue("milk");
  await page.clock.fastForward(300);
  await page.clock.resume();
  await expect(page).toHaveURL("/todos?status=open&q=milk");
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("listitem")).toHaveText(["Buy milk"]);
});

test("a display click waits for a pending status in another definition", async ({ page }) => {
  await page.goto("/todos?status=open");
  const requests = trackRequests(page);
  const release = await holdDone(page);
  const compact = page.getByRole("button", { name: "Compact view" });
  await compact.click();
  await expect(page).toHaveURL("/todos?status=open");
  await expect(compact).toHaveAttribute("aria-pressed", "false");
  await release();
  await expect(page).toHaveURL("/todos?compact=true&status=done");
  await expect(compact).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("listitem")).toHaveText(["Water the plants"]);
  expect(requests).toHaveLength(1);
});

test("leaving the page discards a deferred display change", async ({ page }) => {
  await page.goto("/todos?status=open");
  const release = await holdDone(page);
  await page.getByRole("button", { name: "Compact view" }).click();
  await page.getByRole("link", { name: "Buy milk" }).click();
  await expect(page.getByRole("heading", { name: "Buy milk" })).toBeVisible();
  await release();
  await expect(page).toHaveURL("/todos/Buy%20milk?status=open");
  await page.goBack();
  await expect(page).toHaveURL("/todos?status=open");
  await expect(page.getByRole("searchbox")).toBeVisible();
});

test("a redirect with no newer draft clears the pending status", async ({ page }) => {
  await page.goto("/todos?status=open");
  const release = await holdDone(page, true);
  await release();
  await expect(page.getByRole("navigation")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("button", { name: "Open" })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL("/todos?status=open");
});

test("a slow link prevents a search timer from navigating away", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) => url.pathname.startsWith("/todos/"),
    async (route) => {
      await gate;
      await route.continue();
    },
  );
  const requests = await startTyping(page);
  await page.getByRole("link", { name: "Buy milk" }).click();
  await page.clock.fastForward(500);
  await page.clock.resume();
  release();
  await expect(page.getByRole("heading", { name: "Buy milk" })).toBeVisible();
  expect(requests).toEqual([]);
});

test("a native handler can cancel a local link without losing the search", async ({ page }) => {
  const requests = await startTyping(page);
  const link = page.getByRole("link", { name: "Buy milk" });
  await link.evaluate((anchor) =>
    anchor.addEventListener("click", (event) => event.preventDefault()),
  );
  await link.click();
  await expect(page.getByRole("searchbox")).toHaveValue("milk");
  await page.clock.fastForward(300);
  await page.clock.resume();
  await expect(page).toHaveURL("/todos?q=milk");
  expect(requests).toHaveLength(1);
});
