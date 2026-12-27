import { expect, test } from "@playwright/test";

test("detail and return links keep the list filters across reload", async ({ page }) => {
  const query = "?status=open&page=2&labels=home&labels=work";
  await page.goto("/todos" + query);
  const link = page.getByRole("link", { name: "Buy milk" });
  await expect(link).toHaveAttribute("href", "/todos/Buy%20milk" + query);
  await link.click();
  await expect(page).toHaveURL("/todos/Buy%20milk" + query);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Buy milk" })).toBeVisible();
  await page.getByRole("link", { name: "Back to todos" }).click();
  await expect(page).toHaveURL("/todos" + query);
  await expect(page.getByText("Page 2")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveText(["Buy milk"]);
});

test("streamed correction keeps the encoded ID and removes only invalid keys", async ({ page }) => {
  const id = "a b+c/雪%20";
  const path = "/todos/" + encodeURIComponent(id);
  const query = "?page=1&status=&utm=x&utm=y";
  const response = await page.goto(path + query + "&labels=home&labels=bad&labels=work");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(path + query);
  await expect(page.getByRole("heading")).toHaveText(id);
  await expect(page.getByRole("link", { name: "Back to todos" })).toHaveAttribute("href", "/todos");
  await page.reload();
  await expect(page.getByRole("heading")).toHaveText(id);
  await expect(page).toHaveURL(path + query);
});

test("a bare percent survives a direct visit and correction", async ({ page }) => {
  const response = await page.goto("/todos/100%25?page=0");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL("/todos/100%25");
  await expect(page.getByRole("heading")).toHaveText("100%");
});

test("a route handler returns a single HTTP redirect and leaves valid URLs alone", async ({
  request,
}) => {
  const path = "/api/todos?status=open&labels=home&utm=x&labels=work&utm=y";
  const response = await request.get(path + "&page=0&page=3", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  const target = new URL(response.headers().location!, response.url());
  // Next can group repeated keys. Preserve the order of values within each key.
  expect(target.pathname).toBe("/api/todos");
  expect([...target.searchParams.keys()].sort()).toEqual([
    "labels",
    "labels",
    "status",
    "utm",
    "utm",
  ]);
  expect(target.searchParams.get("status")).toBe("open");
  expect(target.searchParams.getAll("labels")).toEqual(["home", "work"]);
  expect(target.searchParams.getAll("utm")).toEqual(["x", "y"]);
  for (const url of [target.href, path + "&page=1&blank=&q=a%20b"]) {
    const valid = await request.get(url, { maxRedirects: 0 });
    expect(valid.status()).toBe(200);
    expect(await valid.json()).toEqual({
      status: "open",
      page: 1,
      labels: ["home", "work"],
      q: new URL(url, target).searchParams.get("q"),
    });
  }
});

test("a dynamic API redirect preserves the original ID and valid filters", async ({ request }) => {
  for (const todoId of ["a%20b", "100%", "a b+c/雪"]) {
    const path = "/api/todos/" + encodeURIComponent(todoId);
    const query = "?status=open&utm=x&utm=y";
    const response = await request.get(path + query + "&page=0", { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    const target = new URL(response.headers().location!, response.url());
    expect(target.href).toBe(new URL(path + query, response.url()).href);
    const corrected = await request.get(target.href, { maxRedirects: 0 });
    expect(corrected.status()).toBe(200);
    expect(await corrected.json()).toEqual({
      todoId,
      filters: { status: "open", page: 1, labels: null, q: null },
    });
  }
});

test("numeric path params validate requests and round-trip through href", async ({ request }) => {
  const response = await request.get("/api/pages/002");
  expect(await response.json()).toEqual({ page: 2, href: "/api/pages/2" });
  for (const id of ["0", "1e2", "0x10", "1.5"]) {
    const invalid = await request.get("/api/pages/" + id);
    expect(invalid.status(), id).toBe(404);
  }
});

test("a streamed page shows the not-found page for an invalid path param", async ({ page }) => {
  const valid = await page.goto("/pages/002");
  expect(valid?.status()).toBe(200);
  await expect(page.getByRole("heading")).toHaveText("Page 2");
  await expect(page.getByRole("link")).toHaveAttribute("href", "/pages/2");
  for (const id of ["0", "abc", "9007199254740993"]) {
    // Next.js has already sent the status when the streamed content calls notFound().
    const invalid = await page.goto("/pages/" + id);
    expect(invalid?.status(), id).toBe(200);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.locator('meta[name="robots"][content="noindex"]').first()).toBeAttached();
  }
});
