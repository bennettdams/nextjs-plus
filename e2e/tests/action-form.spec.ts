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

test("the edit ID is part of the draft, with no mirrored inputs", async ({ page }) => {
  await start(page);
  await page.goto(home);
  await page.getByRole("link", { name: "Buy milk" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Buy milk");
  await expect(page.locator('input[name="id"]')).toHaveCount(0);
});

test("a second workspace member cannot save the author's todo", async ({ page, context }) => {
  await start(page);
  const author = await context.cookies();
  await page.goto(home);
  await page.getByRole("link", { name: "Buy milk" }).click();
  const title = page.getByLabel("Title");
  await title.fill("Buy oat milk");

  // Keep the editor open while the session changes to another member.
  expect((await page.request.post("/api/membership")).status()).toBe(204);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("form").getByText("Todo unavailable.")).toBeVisible();
  await expect(title).toHaveValue("Buy oat milk");

  await context.addCookies(author);
  await page.reload();
  await expect(title).toHaveValue("Buy milk");
});

test("a stray named input cannot change the submitted draft", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  await title.fill("Buy oat milk");
  await title.evaluate((input: HTMLInputElement) => {
    const hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = input.name;
    hidden.value = "Buy milk";
    input.form!.append(hidden);
  });
  await page.getByRole("button", { name: "Create todo" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved Buy oat milk");
});

test("the user's locale applies to the browser and the server", async ({ page, context }) => {
  const hours = page.getByLabel("Hours");
  const status = page.getByRole("status");
  // The same server handles both, so the action must read the cookie again.
  for (const [locale, text] of [
    ["de-DE", "1.234,5"],
    ["en-US", "1,234.5"],
  ] as const) {
    await context.addCookies([{ name: "locale", value: locale, url: "http://127.0.0.1:3210" }]);
    await page.goto("/estimate");
    await hours.fill(text);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(status).toHaveText("Saved 1234.5");
  }
});

test("a locale change cannot reinterpret a draft number on submit", async ({ page, context }) => {
  const setLocale = (value: string) =>
    context.addCookies([{ name: "locale", value, url: "http://127.0.0.1:3210" }]);
  const hours = page.getByLabel("Hours");
  const save = page.getByRole("button", { name: "Save" });
  const status = page.getByRole("status");
  const error = page.locator("form").getByRole("alert");

  await setLocale("en-US");
  await page.goto("/estimate");
  await hours.fill("1.234");
  await setLocale("de-DE");
  await save.click();
  await expect(error).toContainText("number format changed");
  await expect(status).toBeEmpty();
  await expect(hours).toHaveValue("1.234");

  await page.getByRole("button", { name: "Update number format" }).click();
  await expect(page.getByText("Example: 1,5")).toBeVisible();
  await expect(hours).toHaveValue("1.234");
  await hours.fill("1,234");
  await save.click();
  await expect(status).toHaveText("Saved 1.234");
  await expect(error).toBeEmpty();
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

test("a failed submit focuses the first field the user can fix", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  const hours = page.getByLabel("Estimated hours");
  const create = page.getByRole("button", { name: "Create todo" });
  await hours.fill("-1");
  await create.click();
  await expect(title).toBeFocused();
  await title.fill("Buy milk");
  await create.click();
  await expect(hours).toBeFocused();
  await hours.fill("");

  // Only the server knows that the title is taken.
  await create.click();
  await expect(page.getByText(duplicate)).toBeVisible();
  await expect(title).toBeFocused();

  // A read-only control can't be fixed here, so skip it.
  await title.fill("X");
  await hours.fill("-1");
  await title.evaluate((input: HTMLInputElement) => (input.readOnly = true));
  await create.click();
  await expect(hours).toBeFocused();
});

test("a server error does not take focus from a control the user moved to", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  const hours = page.getByLabel("Estimated hours");
  await page.getByLabel("Title").fill("Buy milk");
  const release = await holdSave(page);
  try {
    await page.getByRole("button", { name: "Create todo" }).click();
    await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
    await hours.focus();
  } finally {
    release();
  }
  await expect(page.getByText(duplicate)).toBeVisible();
  await expect(hours).toBeFocused();
});

test("a server error takes focus from an element around the form", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  await title.fill("Buy milk");
  const release = await holdSave(page);
  try {
    await page.getByRole("button", { name: "Create todo" }).click();
    await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
    // A dialog can focus its container when the submit button is disabled.
    await page.getByRole("main").evaluate((main) => {
      main.tabIndex = -1;
      main.focus();
    });
  } finally {
    release();
  }
  await expect(page.getByText(duplicate)).toBeVisible();
  await expect(title).toBeFocused();
});

test("a failed submit scrolls to the message if no control can take focus", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  await title.fill("X");
  await title.evaluate((input: HTMLInputElement) => {
    input.readOnly = true;
    input.form!.querySelector("fieldset")!.style.marginTop = "300vh";
  });
  const create = page.getByRole("button", { name: "Create todo" });
  await create.press("Enter");
  await expect(page.getByText("Use at least three characters.")).toBeInViewport();
  await expect(create).toBeFocused();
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

  // Number("1e2") is 100, but the decimal decoder rejects exponents.
  await hours.fill("1e2");
  await create.click();
  await expect(hours).toHaveAccessibleDescription("Enter a number of hours.");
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
  await expect(hours).toHaveValue("-");
  await save.click();
  await expect(hours).toHaveAccessibleDescription("Enter a number of hours.");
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
      : "a pending reset holds the previous defaults until the next reset",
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
      await expect(title).toHaveValue(laterEdit ? "Buy oat milk" : "Buy milk");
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
    notes.addEventListener("input", (event) => event.stopPropagation());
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

test("a server root error survives edits and clears on reset", async ({ page, context }) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  await title.fill("Draft");
  const session = await context.cookies();
  await context.clearCookies();
  await page.getByRole("button", { name: "Create todo" }).click();
  const error = page.getByText("Open a workspace first.");
  await expect(error).toBeVisible();
  await title.fill("New draft");
  await expect(error).toBeVisible();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(error).toHaveCount(0);
  await expect(title).toHaveValue("");
  await context.addCookies(session);
  await page.goto(home);
  await expect(page.getByRole("link", { name: "Buy milk" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Draft" })).toHaveCount(0);
});

test("a silent change to a text control blocks stale writes until the user edits again", async ({
  page,
}) => {
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  await title.fill("Call Sam");
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") posts++;
  });
  await title.evaluate((input: HTMLInputElement) => {
    input.value = "Call Lee";
  });
  await expect(title).toHaveValue("Call Lee");
  await page.getByRole("button", { name: "Create todo" }).click();
  await expect(title).toHaveAccessibleDescription(/Re-enter it/);
  await expect(title).toBeFocused();
  await title.press("Enter");
  expect(posts).toBe(0);
  await title.fill("Call Alex");
  await title.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Saved Call Alex");
  expect(posts).toBe(1);
});

test("local errors follow remaining rows and revalidate across titles", async ({ page }) => {
  await page.goto("/todo-batch");
  const titles = page.getByLabel("Title");
  const save = page.getByRole("button", { name: "Save" });
  await save.click();
  await expect(titles.last()).toBeFocused();
  await page.getByText("Remove").first().click();
  await expect(titles).toHaveAccessibleDescription("Enter a title.");
  await titles.fill("Buy milk");
  await page.getByText("Add todo").click();
  await titles.last().fill(" BUY MILK ");
  await save.click();
  await expect(titles.last()).toHaveAccessibleDescription("Duplicate title.");
  await titles.first().fill("Buy oat milk");
  await expect(titles.last()).toHaveAttribute("aria-invalid", "false");
});

test("a late field error follows a row through removal and unrelated edits", async ({ page }) => {
  await page.goto("/todo-batch");
  const titles = page.getByLabel("Title");
  const save = page.getByRole("button", { name: "Save" });
  await titles.last().fill("Buy bread");
  const release = await holdSave(page);
  try {
    await save.click();
    await expect(save).toBeDisabled();
    await page.getByText("Remove").first().click();
    await page.getByRole("slider").press("End");
  } finally {
    release();
  }
  await expect(titles).toHaveAccessibleDescription("Title already taken.");
  await expect(page.getByRole("slider")).toBeFocused();
  await titles.fill("Buy oats");
  await expect(titles).toHaveAttribute("aria-invalid", "false");
  await save.click();
  await expect(page.getByRole("status")).toHaveText("Saved 1");
  await expect(titles).toHaveValue("Buy oats");
});

test("without a reset, the submitted draft stays and becomes the new default", async ({ page }) => {
  await page.goto("/todo-batch");
  const titles = page.getByLabel("Title");
  const save = page.getByRole("button", { name: "Save" });
  const status = page.getByRole("status");
  const reset = page.getByRole("button", { name: "Reset" });
  await titles.last().fill("Buy oats");
  const release = await holdSave(page);
  try {
    await save.click();
    await expect(save).toBeDisabled();
    await page.getByText("Remove").first().click();
  } finally {
    release();
  }
  await expect(status).toHaveText("Saved 2");
  await expect(titles).toHaveCount(1);

  // The default is the submitted list, without the later removal.
  await reset.click();
  await expect(titles).toHaveCount(2);
  await expect(titles.last()).toHaveValue("Buy oats");

  // A saved draft starts over, so errors wait until the user leaves the field.
  await page.getByText("Remove").first().click();
  await save.click();
  await expect(status).toHaveText("Saved 1");
  await titles.fill("");
  await expect(titles).toHaveAttribute("aria-invalid", "false");
  await titles.blur();
  await expect(titles).toHaveAccessibleDescription("Enter a title.");
  await reset.click();
  await expect(titles).toHaveCount(1);
  await expect(titles).toHaveValue("Buy oats");
});

test("a corrected row ignores a pending conflict", async ({ page }) => {
  await page.goto("/todo-batch");
  const title = page.getByLabel("Title").last();
  const save = page.getByRole("button", { name: "Save" });
  await title.fill("Buy bread");
  const release = await holdSave(page);
  try {
    await save.click();
    await expect(save).toBeDisabled();
    await title.fill("Buy oats");
  } finally {
    release();
  }
  await expect(save).toBeEnabled();
  await expect(title).toHaveAttribute("aria-invalid", "false");
  await expect(page.getByText("Title already taken.")).toHaveCount(0);
});

test("50 rows retain text and slider edits with validation errors visible", async ({ page }) => {
  await page.goto("/todo-batch");
  await page.getByText("Add todo").evaluate((button: HTMLButtonElement) => {
    for (let i = 2; i < 50; i++) button.click();
  });
  const titles = page.getByLabel("Title");
  await expect(titles).toHaveCount(50);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(titles.last()).toHaveAccessibleDescription("Enter a title.");
  await titles.first().fill("");
  await titles.first().pressSequentially("Buy oat milk");
  const slider = page.getByRole("slider").first();
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  if (!box) throw new Error("Missing priority control");
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.2, y, { steps: 20 });
  await page.mouse.up();
  await expect(slider).toHaveValue(/^[12]$/);
  await expect(titles.first()).toHaveValue("Buy oat milk");
  await expect(titles.last()).toHaveAccessibleDescription("Enter a title.");
});

test("the draft picks up text entered before hydration", async ({ page }) => {
  await start(page);
  let release!: () => void;
  const scripts = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await scripts;
    await route.continue();
  });
  await page.goto("/todos/new", { waitUntil: "commit" });
  const title = page.getByLabel("Title");
  await title.fill("Call Sam");
  await page.getByRole("radio", { name: "work" }).check();
  release();
  // The hook can't read a custom binding, so the control shows the draft again.
  await expect(page.getByRole("radio", { name: "home" })).toBeChecked();
  await expect(title).toHaveValue("Call Sam");
  await title.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Saved Call Sam");
});

test("text that Firefox restores on reload stays in the draft", async ({ page, browserName }) => {
  test.skip(browserName !== "firefox", "Other browsers start with an empty form.");
  await start(page);
  await page.goto("/todos/new");
  const title = page.getByLabel("Title");
  await title.fill("Call Sam");
  await page.getByRole("radio", { name: "work" }).check();
  await page.reload();
  await expect(page.getByRole("radio", { name: "home" })).toBeChecked();
  await expect(title).toHaveValue("Call Sam");
  await title.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Saved Call Sam");
});

test("a submit before hydration keeps the values out of the URL", async ({ page }) => {
  await page.route("**/_next/static/**/*.js*", (route) => route.abort());
  await page.goto("/workspace");
  await page.getByLabel("Workspace name").fill("Secret project");
  const navigation = page.waitForRequest((request) => request.isNavigationRequest());
  await page.getByRole("button", { name: "Create workspace" }).click();
  const request = await navigation;
  expect(request.method()).toBe("POST");
  expect(request.url()).not.toContain("Secret");
  await expect(page.getByLabel("Workspace name")).toHaveValue("");
  await expect(page).toHaveURL("/workspace");
});
