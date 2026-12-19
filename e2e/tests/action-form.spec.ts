import { expect, test, type Page } from "@playwright/test";

const home = "/todos?status=open&page=2&labels=home";
const work = "/todos?status=open&page=2&labels=work";
const duplicate = "This title is already in use.";

async function start(page: Page) {
  await page.goto("/workspace");
  await page.getByLabel("Workspace name").fill("Personal");
  await page.getByRole("button", { name: "Create workspace" }).click();
  await expect(page.getByRole("link", { name: "Open Personal" })).toBeVisible();
}

async function holdSave(page: Page) {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    page.url(),
    async (route) => {
      if (route.request().method() === "POST") await pending;
      await route.continue();
    },
    { times: 1 },
  );
  return release;
}

test("create, correct a rejected edit, and move between filtered lists", async ({ page }) => {
  await start(page);
  await page.goto(home);
  await page.getByRole("link", { name: "New todo" }).click();
  const title = page.getByLabel("Title");
  const list = (name: string) => page.getByRole("radio", { name });
  const status = page.getByRole("status");
  await title.fill("  Call Sam  ");
  await title.press("Enter");
  await expect(status).toHaveText("Saved Call Sam");
  await expect(title).toHaveValue("");

  // Warm the destination before the move, including its empty result.
  await page.goto(work);
  await expect(page.getByText("Personal")).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(0);
  await page.goto(home);
  await page.getByRole("link", { name: "Call Sam" }).click();
  await expect(title).toHaveValue("Call Sam");
  const detail = page.url();
  await title.fill("   Buy milk ");
  await list("work").check();
  const save = page.getByRole("button", { name: "Save changes" });
  await save.click();
  await expect(page.getByText(duplicate)).toBeVisible();
  await expect(page.getByRole("heading")).toHaveText("Call Sam");
  await expect(title).toHaveValue("   Buy milk ");
  await expect(list("work")).toBeChecked();
  await list("home").check();
  await expect(page.getByText(duplicate)).toBeVisible();
  await title.fill(" Email Sam ");
  await expect(page.getByText(duplicate)).toHaveCount(0);
  await list("work").check();
  await save.click();
  await expect(status).toHaveText("Saved Email Sam");
  await expect(title).toHaveValue("Email Sam");
  await expect(list("work")).toBeChecked();
  await expect(page).toHaveURL(detail);
  await page.reload();
  await expect(page.getByRole("heading")).toHaveText("Email Sam");
  await expect(list("work")).toBeChecked();
  await page.getByRole("link", { name: "Back to todos" }).click();
  await expect(page).toHaveURL(home);
  await page.reload();
  await expect(page.getByRole("link", { name: "Buy milk" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sam/ })).toHaveCount(0);
  await page.goto(work);
  await page.reload();
  await expect(page.getByRole("link", { name: "Email Sam" })).toBeVisible();
});

test("field errors clear the success notice but keep the last saved todo", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") posts++;
  });
  const title = page.getByLabel("Title");
  const create = page.getByRole("button", { name: "Create todo" });
  await title.fill("First todo");
  await create.click();
  const notice = page.getByRole("status");
  await expect(notice).toHaveText("Saved First todo");
  const lastTodo = page.getByRole("link", { name: "Edit last todo: First todo" });
  await expect(lastTodo).toBeVisible();
  await title.fill("X");
  await expect(title).toHaveAttribute("aria-invalid", "false");
  await title.press("Tab");
  await expect(title).toHaveAccessibleDescription(
    "Use a unique title. Use at least three characters.",
  );
  await create.click();
  await expect(title).toHaveValue("X");
  await expect(title).toHaveAttribute("aria-invalid", "true");
  await expect(notice).toBeEmpty();
  await expect(lastTodo).toBeVisible();
  await title.fill("Buy milk");
  await expect(title).toHaveAccessibleDescription("Use a unique title.");
  expect(posts).toBe(1);
  await create.click();
  await expect(page.getByText(duplicate)).toBeVisible();
  await expect(notice).toBeEmpty();
  await expect(lastTodo).toBeVisible();
  expect(posts).toBe(2);
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(title).toHaveValue("");
  await expect(title).toHaveAttribute("aria-invalid", "false");
  await expect(lastTodo).toBeVisible();
  await title.fill("  Second todo  ");
  await create.click();
  await page.getByRole("link", { name: "Edit last todo: Second todo" }).click();
  await expect(page.getByRole("heading")).toHaveText("Second todo");
});

test("Zod messages take priority over required, minimum and decoding errors", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  const hours = page.getByLabel("Estimated hours");
  const create = page.getByRole("button", { name: "Create todo" });
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") posts++;
  });
  await hours.fill("-1");
  await create.click();
  await expect(title).toHaveAccessibleDescription("Use a unique title. Enter a title.");
  await expect(hours).toHaveAccessibleDescription("Hours must be positive.");

  // Exponents are valid HTML numbers but the decimal decoder rejects them.
  await hours.fill("1e2");
  await create.click();
  await expect(hours).toHaveAccessibleDescription("Expected a decimal number");
  await expect(title).toHaveAccessibleDescription("Use a unique title. Enter a title.");
  await title.fill("X");
  await expect(title).toHaveAccessibleDescription(
    "Use a unique title. Use at least three characters.",
  );
  expect(posts).toBe(0);
});

test("an incomplete number cannot clear a nullable field, but deleting it can", async ({
  page,
}) => {
  await start(page);
  await page.goto(home);
  await page.getByRole("link", { name: "Buy milk" }).click();
  const hours = page.getByLabel("Estimated hours");
  const save = page.getByRole("button", { name: "Save changes" });
  await hours.fill("2.5");
  await save.click();
  await expect(page.getByRole("status")).toHaveText("Saved Buy milk");
  await page.reload();
  await expect(hours).toHaveValue("2.5");

  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") posts++;
  });
  await hours.fill("");
  await hours.pressSequentially("-");
  const message = await hours.evaluate((input: HTMLInputElement) => input.validationMessage);
  expect(message).not.toBe("");
  await save.click();
  await expect(hours).toHaveAccessibleDescription(message);
  expect(posts).toBe(0);
  await hours.press("Backspace");
  await expect(hours).toHaveAttribute("aria-invalid", "false");
  await save.click();
  await expect(page.getByRole("status")).toHaveText("Saved Buy milk");
  expect(posts).toBe(1);
  await page.reload();
  await expect(hours).toHaveValue("");
});

test("an edit or reset during a save wins over the late response", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  const create = page.getByRole("button", { name: "Create todo" });
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") posts++;
  });
  for (const [value, reset] of [
    ["Buy milk", false],
    ["New draft", false],
    ["Water the plants", true],
    ["Fresh todo", true],
  ] as const) {
    const release = await holdSave(page);
    await title.fill(value);
    try {
      await create.click();
      await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
      await title.evaluate((input: HTMLInputElement) => input.form!.requestSubmit());
      if (reset) await page.getByRole("button", { name: "Reset" }).click();
      else await title.fill("Later edit");
    } finally {
      release();
    }
    await expect(create).toBeEnabled();
    await expect(title).toHaveValue(reset ? "" : "Later edit");
    if (reset) await expect(page.getByRole("status")).toBeEmpty();
    await expect(title).toHaveAttribute("aria-invalid", "false");
    await expect(page.getByText(duplicate)).toHaveCount(0);
  }
  expect(posts).toBe(4);
});

for (const laterEdit of [false, true]) {
  test(
    laterEdit
      ? "reset keeps a newer draft until the next reset"
      : "reset adopts the saved edit when it arrives",
    async ({ page }) => {
      await start(page);
      await page.goto(home);
      await page.getByRole("link", { name: "Buy milk" }).click();
      const title = page.getByLabel("Title");
      const hours = page.getByLabel("Estimated hours");
      const workList = page.getByRole("radio", { name: "work" });
      const reset = page.getByRole("button", { name: "Reset", exact: true });
      await title.fill("  Edited milk  ");
      await hours.fill("2.5");
      await workList.check();
      const release = await holdSave(page);
      try {
        await page.getByRole("button", { name: "Save changes" }).click();
        await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
        await reset.click();
        await expect(title).toHaveValue("Buy milk");
        await expect(workList).not.toBeChecked();
        if (laterEdit) await title.fill("Buy oat milk");
      } finally {
        release();
      }
      await expect(page.getByRole("heading")).toHaveText("Edited milk");
      await expect(title).toHaveValue(laterEdit ? "Buy oat milk" : "Edited milk");
      await expect(page.getByRole("status")).toBeEmpty();
      await reset.click();
      await expect(title).toHaveValue("Edited milk");
      await expect(workList).toBeChecked();
      await expect(hours).toHaveValue("2.5");
    },
  );
}

test("a rejected edit never replaces the last saved defaults", async ({ page }) => {
  await start(page);
  await page.goto(home);
  await page.getByRole("link", { name: "Buy milk" }).click();
  const title = page.getByLabel("Title");
  const hours = page.getByLabel("Estimated hours");
  const save = page.getByRole("button", { name: "Save changes" });
  await title.fill("  Edited milk  ");
  await hours.fill("2.5");
  await save.click();
  await expect(page.getByRole("status")).toHaveText("Saved Edited milk");

  await title.fill("Water the plants");
  await hours.fill("4");
  await save.click();
  await expect(page.getByText(duplicate)).toBeVisible();
  await expect(hours).toHaveValue("4");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(title).toHaveValue("Edited milk");
  await expect(hours).toHaveValue("2.5");
  await expect(page.getByText(duplicate)).toHaveCount(0);
});

test("a second list selection survives an earlier move and resets to the saved list", async ({
  page,
}) => {
  await start(page);
  await page.goto(home);
  await page.getByRole("link", { name: "Buy milk" }).click();
  const list = (name: string) => page.getByRole("radio", { name });
  await list("work").check();
  const release = await holdSave(page);
  const save = page.getByRole("button", { name: "Save changes" });
  try {
    await save.click();
    await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await list("home").check();
  } finally {
    release();
  }
  await expect(save).toBeEnabled();
  await expect(list("home")).toBeChecked();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(list("work")).toBeChecked();
});

test("success preserves edits to controls outside the validation schema", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  await title.fill("Call Sam");
  await title.evaluate((input: HTMLInputElement) => {
    const notes = document.createElement("textarea");
    notes.name = "notes";
    input.form!.append(notes);
  });
  const release = await holdSave(page);
  const notes = page.locator("textarea");
  try {
    await page.getByRole("button", { name: "Create todo" }).click();
    await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await notes.fill("Ask about the meeting");
  } finally {
    release();
  }
  await expect(page.getByRole("status")).toHaveText("Saved Call Sam");
  await expect(notes).toHaveValue("Ask about the meeting");
});

test("a server root error survives edits and clears on reset", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  await title.fill("Draft");
  await title.evaluate((input: HTMLInputElement) => {
    const field = document.createElement("input");
    field.type = "hidden";
    field.name = "authorId";
    field.value = "forged";
    input.form!.append(field);
  });
  await page.getByRole("button", { name: "Create todo" }).click();
  const error = page.getByText("Field supplied twice");
  await expect(error).toBeVisible();
  await title.fill("New draft");
  await expect(error).toBeVisible();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(error).toHaveCount(0);
  await expect(title).toHaveValue("");
  await page.goto(home);
  await expect(page.getByRole("link", { name: "Buy milk" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Draft" })).toHaveCount(0);
});

for (const javaScriptEnabled of [false, true]) {
  test.describe(javaScriptEnabled ? "before hydration" : "without JavaScript", () => {
    test.use({ javaScriptEnabled });
    test("native form posts preserve only the allowed draft and accept a correction", async ({
      page,
    }) => {
      if (javaScriptEnabled) await page.route("**/_next/static/**/*.js*", (route) => route.abort());
      await start(page);
      await page.goto("/todos/new");
      const title = page.getByLabel("Title");
      const list = (name: string) => page.getByRole("radio", { name });
      const create = page.getByRole("button", { name: "Create todo" });
      await title.fill(" X ");
      await list("work").check();
      await title.evaluate((input: HTMLInputElement) => {
        const password = document.createElement("input");
        password.type = "password";
        password.name = "password";
        password.value = "private-test-value";
        input.form!.append(password);
      });
      const response = page.waitForResponse((response) => response.request().method() === "POST");
      await create.click();
      await expect(page.getByText("Use at least three characters.")).toBeVisible();
      await expect(title).toHaveValue(" X ");
      await expect(list("work")).toBeChecked();
      expect(await (await response).text()).not.toContain("private-test-value");
      await title.fill("Write letter");
      await create.click();
      await expect(title).toHaveValue("");
      await expect(page.getByRole("status")).toHaveText("Saved Write letter");
      await title.fill("Write letter");
      await create.click();
      await expect(page.getByText(duplicate)).toBeVisible();
    });
  });
}
