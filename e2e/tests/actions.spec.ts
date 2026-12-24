import { expect, test, type Page } from "@playwright/test";

const open = "/todos?status=open&labels=home&labels=work";
const done = "/todos?status=done&labels=home&labels=work";

async function start(page: Page, name = "Personal") {
  await page.goto("/workspace");
  await page.getByLabel("Workspace name").fill(name);
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("link", { name: "Open " + name })).toBeVisible();
  await page.goto(open);
  await expect(page.getByRole("button", { name: "Complete" })).toBeVisible();
}

test("complete and delete refresh filtered results and survive reload", async ({ page }) => {
  await start(page);
  const milk = page.getByRole("link", { name: "Buy milk" });
  const plants = page.getByRole("link", { name: "Water the plants" });
  await page.getByRole("button", { name: "Complete" }).click();
  await expect(milk).toHaveCount(0);
  await expect(page.getByRole("status")).toHaveText("Completed Buy milk");
  await expect(page).toHaveURL(open);
  await page.reload();
  await expect(page.getByText("Personal")).toBeVisible();
  await expect(milk).toHaveCount(0);

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page).toHaveURL(done);
  await expect(milk).toBeVisible();
  await page.reload();
  await expect(milk).toBeVisible();
  await expect(page.getByRole("button", { name: "Complete" })).toHaveCount(0);
  await page
    .getByRole("listitem")
    .filter({ has: milk })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(milk).toHaveCount(0);
  await expect(plants).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Deleted Buy milk");
  await expect(page).toHaveURL(done);
  await page.reload();
  await expect(plants).toBeVisible();
  await expect(milk).toHaveCount(0);
});

test("callbacks clear old notices on failure and leave dismissed notices closed", async ({
  page,
}) => {
  await start(page);
  await page.getByRole("button", { name: "All" }).click();
  const milk = page.getByRole("listitem").filter({ hasText: "Buy milk" });
  const notice = page.getByRole("status");
  await milk.getByRole("button", { name: "Complete" }).click();
  await expect(notice).toHaveText("Completed Buy milk");
  const remove = milk.getByRole("button", { name: "Delete" });
  await remove.evaluate((button: HTMLButtonElement) => {
    button.value = "invalid";
  });
  await remove.click();
  await expect(milk.getByRole("alert")).toHaveText("Choose Complete or Delete.");
  await expect(notice).toBeEmpty();
  await remove.evaluate((button: HTMLButtonElement) => {
    button.value = "delete";
  });
  await remove.click();
  await expect(notice).toHaveText("Deleted Buy milk");
  await page.getByRole("button", { name: "Dismiss" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Done", pressed: true })).toBeVisible();
  await expect(notice).toBeEmpty();
});

test("the server rejects forged identity, duplicate IDs and invalid button submissions", async ({
  page,
}) => {
  await start(page);
  const complete = page.getByRole("button", { name: "Complete" });
  for (const [field, value, message] of [
    ["authorId", "forged", "Field supplied twice"],
    ["todoId", "duplicate", "Expected a single value"],
    ["intent", "move", "Choose Complete or Delete."],
    ["todoId", "", "Invalid todo ID."],
  ] as const) {
    await complete.evaluate(
      (button: HTMLButtonElement, { field, value }) => {
        const form = button.form!;
        if (field === "intent") button.value = value;
        else if (!value) form.querySelector<HTMLInputElement>("input[name=todoId]")!.value = "";
        else {
          const input = document.createElement("input");
          input.type = "hidden";
          input.name = field;
          input.value = value;
          form.append(input);
        }
      },
      { field, value },
    );
    await complete.click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(message);
    await page.reload();
    await expect(complete).toBeVisible();
  }
});

test("an expired session and an ID from another workspace cannot change a todo", async ({
  page,
  context,
}) => {
  await start(page, "First");
  const original = await context.cookies();
  const id = page.locator("input[name=todoId]");
  const firstId = await id.inputValue();
  const complete = page.getByRole("button", { name: "Complete" });
  const error = page.getByRole("main").getByRole("alert");
  await context.clearCookies();
  await complete.click();
  await expect(error).toHaveText("Open a workspace first.");

  await start(page, "Second");
  await id.evaluate((input: HTMLInputElement, value) => {
    input.value = value;
  }, firstId);
  await complete.click();
  await expect(error).toHaveText("Todo unavailable.");
  await page.reload();
  await expect(page.getByText("Second")).toBeVisible();
  await expect(complete).toBeVisible();
  await context.addCookies(original);
  await page.reload();
  await expect(page.getByText("First")).toBeVisible();
  await expect(complete).toBeVisible();
});

test("the workspace form validates locally and protects the corrected draft while saving", async ({
  page,
}) => {
  await page.goto("/workspace");
  const name = page.getByLabel("Workspace name");
  await name.fill(" X ");
  const create = page.getByRole("button", { name: "Create workspace" });
  await create.click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Use at least three characters.",
  );
  await expect(name).toBeEditable();
  await expect(name).toHaveValue(" X ");
  await name.fill(" Shared ");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/workspace", async (route) => {
    if (route.request().method() === "POST") await pending;
    await route.continue();
  });
  try {
    await create.click();
    await expect(name).not.toBeEditable();
    await expect(name).toHaveValue(" Shared ");
    await expect(create).toBeDisabled();
  } finally {
    release();
  }
  const open = page.getByRole("link", { name: "Open Shared" });
  await expect(open).toHaveAttribute("href", "/todos");
  await open.click();
  await expect(page.getByText("Shared", { exact: true })).toBeVisible();
});

for (const javaScriptEnabled of [false, true]) {
  test.describe(javaScriptEnabled ? "before hydration" : "without JavaScript", () => {
    test.use({ javaScriptEnabled });
    test("native actions return only the allowed draft and accept a correction", async ({
      page,
    }) => {
      if (javaScriptEnabled) await page.route("**/_next/static/**/*.js*", (route) => route.abort());
      await page.goto("/workspace");
      const name = page.getByLabel("Workspace name");
      await name.fill(" X ");
      await name.evaluate((input: HTMLInputElement) => {
        const password = document.createElement("input");
        password.type = "password";
        password.name = "password";
        password.value = "private-test-value";
        input.form!.append(password);
      });
      const button = page.getByRole("button", { name: "Create workspace" });
      const response = page.waitForResponse(
        (response) =>
          response.request().isNavigationRequest() && response.request().method() === "POST",
      );
      await button.click();
      await expect(page.getByRole("main").getByRole("alert")).toHaveText(
        "Use at least three characters.",
      );
      await expect(name).toHaveValue(" X ");
      expect(await (await response).text()).not.toContain("private-test-value");
      await name.fill("Shared");
      await button.click();
      await expect(page.getByRole("link", { name: "Open Shared" })).toBeVisible();
    });
  });
}

test("a rejected edit and a write in another workspace leave a warm detail intact", async ({
  page,
  context,
}) => {
  await start(page, "First");
  const original = await context.cookies();
  await page.getByRole("link", { name: "Buy milk" }).click();
  const heading = page.getByRole("heading");
  await expect(heading).toHaveText("Buy milk");
  const detail = page.url();
  const revision = await heading.getAttribute("data-test-revision");
  expect(revision).toBeTruthy();
  await page.getByLabel("Title").fill("Water the plants");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("This title is already in use.")).toBeVisible();
  await page.reload();
  await expect(heading).toHaveAttribute("data-test-revision", revision!);
  await expect(page.getByLabel("Title")).toHaveValue("Buy milk");

  await start(page, "Second");
  await page.getByRole("button", { name: "Complete" }).click();
  await expect(page.getByRole("status")).toHaveText("Completed Buy milk");
  await page.goto(detail);
  await expect(heading).toHaveText("Todo unavailable.");
  await context.addCookies(original);
  await page.reload();
  await expect(heading).toHaveAttribute("data-test-revision", revision!);
  await page.goto(open);
  await expect(page.getByRole("button", { name: "Complete" })).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("status")).toHaveText("Deleted Buy milk");
  await page.goto(detail);
  await expect(heading).toHaveText("Todo unavailable.");
});

test("revoking a viewer denies a warm detail while the other viewer keeps access", async ({
  page,
  context,
}) => {
  await start(page);
  const author = await context.cookies();
  await page.getByRole("link", { name: "Buy milk" }).click();
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Buy milk");
  const detail = page.url();
  const authorRevision = await heading.getAttribute("data-test-revision");
  expect(authorRevision).toBeTruthy();
  await page.reload();
  await expect(heading).toHaveAttribute("data-test-revision", authorRevision!);

  // The second member can run the same query but cannot see the author's row.
  expect((await page.request.post("/api/membership")).status()).toBe(204);
  const member = await context.cookies();
  await page.reload();
  await expect(heading).toHaveText("Todo unavailable.");
  const memberRevision = await heading.getAttribute("data-test-revision");
  expect(memberRevision).toBeTruthy();
  expect(memberRevision).not.toBe(authorRevision);
  await page.reload();
  await expect(heading).toHaveAttribute("data-test-revision", memberRevision!);

  await context.addCookies(author);
  expect((await page.request.delete("/api/membership")).status()).toBe(204);
  const session = author.find((cookie) => cookie.name === "session")!;
  expect(await context.cookies()).toContainEqual(
    expect.objectContaining({ name: "session", value: session.value }),
  );
  await page.reload();
  await expect(page).toHaveURL(detail);
  await expect(heading).toHaveText("404");
  await expect(page.getByLabel("Title")).toHaveCount(0);

  await context.addCookies(member);
  await page.reload();
  await expect(heading).toHaveText("Todo unavailable.");
  await expect(heading).toHaveAttribute("data-test-revision", memberRevision!);
});

test("profiled revalidation refreshes the prerendered page and subsequent revisions", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "All projects share the same prerendered page and tag.");
  expect((await page.request.post("/api/examples")).status()).toBe(401);
  await start(page);
  await page.goto("/examples");
  const revision = page.getByText(/^Revision /);
  for (let i = 0; i < 2; i++) {
    const before = await revision.innerText();
    await page.reload();
    await expect(revision).toHaveText(before);
    expect((await page.request.post("/api/examples")).status()).toBe(204);
    await expect
      .poll(async () => {
        await page.reload();
        return revision.innerText();
      })
      .not.toBe(before);
  }
});
