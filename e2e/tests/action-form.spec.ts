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

test("hidden ID errors appear at the form level and a missing ID cannot create a todo", async ({
  page,
}) => {
  await start(page);
  await page.goto(home);
  await page.getByRole("link", { name: "Buy milk" }).click();
  const id = page.locator('input[type="hidden"][name="id"]');
  const original = await id.inputValue();
  const title = page.getByLabel("Title");
  await title.fill("Buy oat milk");
  const error = page.locator("form").getByText(/Invalid todo ID|Todo unavailable/);
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") posts++;
  });

  // Submit before React can restore the controlled value.
  async function submit(value: string) {
    await id.evaluate((input: HTMLInputElement, value) => {
      input.value = value;
      input.form!.requestSubmit();
    }, value);
  }

  // A disabled control stays in the form but contributes no ID to FormData.
  await id.evaluate((input: HTMLInputElement) => {
    input.disabled = true;
    input.form!.requestSubmit();
    input.disabled = false;
  });
  await expect(error).toHaveText("Invalid todo ID.");
  await expect(title).toHaveValue("Buy oat milk");
  expect(posts).toBe(0);
  await submit("00000000-0000-4000-8000-000000000001");
  await expect(error).toHaveText("Todo unavailable.");
  await expect(title).toHaveValue("Buy oat milk");
  expect(posts).toBe(1);
  await submit(original);
  await expect(page.getByRole("status")).toHaveText("Saved Buy oat milk");
  await expect(error).toHaveCount(0);
});

test("a missing ID input shows its error at the form level", async ({ page }) => {
  await start(page);
  await page.goto(home);
  await page.getByRole("link", { name: "Buy milk" }).click();
  const title = page.getByLabel("Title");
  await title.fill("Buy oat milk");
  let posts = 0;
  page.on("request", (request) => {
    if (request.method() === "POST") posts++;
  });
  await page.locator('input[type="hidden"][name="id"]').evaluate((input) => input.remove());
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("form").getByText("Invalid todo ID.")).toHaveCount(1);
  await expect(title).toHaveValue("Buy oat milk");
  await expect(title).toHaveAttribute("aria-invalid", "false");

  // Errors for visible fields stay inline.
  await title.fill("X");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Use at least three characters.")).toHaveCount(1);
  await expect(page.locator("form").getByText("Invalid todo ID.")).toHaveCount(1);
  expect(posts).toBe(0);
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

test("a hidden control sharing a visible field name keeps the error inline", async ({ page }) => {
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
  await expect(title).toHaveAccessibleDescription("Use a unique title. Expected a single value");
  await expect(page.getByText("Expected a single value")).toHaveCount(1);
});

test("a submit button sharing a field name shows its error at the form level", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  // Replace the text input. React restores the type of an input it still renders.
  await page.getByLabel("Title").evaluate((input: HTMLInputElement) => {
    const button = document.createElement("input");
    button.type = "submit";
    button.name = input.name;
    button.value = "X";
    input.form!.append(button);
    // Without its own error element, the message can only appear at the form level.
    input.form!.querySelector('[id*="-error-title"]')!.remove();
    input.remove();
  });
  await page.getByRole("button", { name: "X", exact: true }).click();
  await expect(page.locator("form").getByText("Use at least three characters.")).toHaveCount(1);
});

test("a custom widget with a hidden input shows its error once", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  await page.getByLabel("Title").evaluate((input: HTMLInputElement) => {
    const hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = input.name;
    hidden.value = "X";
    input.form!.append(hidden);
    input.remove();
  });
  await page.getByRole("button", { name: "Create todo" }).click();
  const error = page.locator("form").getByText("Use at least three characters.");
  await expect(error).toHaveCount(1);
  await expect(error).toHaveId(/-error-title$/);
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

test("a failed submit focuses the selected radio button", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  await page.getByLabel("Title").fill("Buy oat milk");
  const work = page.getByRole("radio", { name: "work" });
  await work.check();
  // Submit before React can restore the value.
  await work.evaluate((input: HTMLInputElement) => {
    input.value = "other";
    input.form!.requestSubmit();
  });
  await expect(page.getByText("Choose a list.")).toBeVisible();
  await expect(work).toBeFocused();
});

test("a failed submit scrolls to the message if no control can take focus", async ({ page }) => {
  await start(page);
  await page.goto("/todos/new");
  await page.getByLabel("Title").evaluate((input: HTMLInputElement) => {
    const hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = input.name;
    hidden.value = "X";
    input.form!.append(hidden);
    input.form!.querySelector("fieldset")!.style.marginTop = "300vh";
    input.remove();
  });
  const create = page.getByRole("button", { name: "Create todo" });
  // Safari doesn't focus a button on click, so use the keyboard.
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

  // Exponents are valid HTML numbers but the decimal decoder rejects them.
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

for (const internal of [true, false]) {
  test(
    internal
      ? "a widget's internal input event does not prevent a successful reset"
      : "a widget can forward a user edit to prevent a reset",
    async ({ page }) => {
      await start(page);
      await page.goto("/todos/new");
      const title = page.getByLabel("Title");
      await title.fill("Call Sam");
      const release = await holdSave(page);
      try {
        await page.getByRole("button", { name: "Create todo" }).click();
        await expect(page.getByRole("button", { name: "Saving…" })).toBeDisabled();
        await title.evaluate((input: HTMLInputElement, internal) => {
          // Sliders stop programmatic updates and bubble user edits.
          const slider = document.createElement("input");
          slider.hidden = true;
          if (internal) slider.addEventListener("input", (event) => event.stopPropagation());
          input.form!.append(slider);
          slider.value = internal ? "0" : "7";
          slider.dispatchEvent(new Event("input", { bubbles: true }));
        }, internal);
      } finally {
        release();
      }
      await expect(page.getByRole("status")).toHaveText("Saved Call Sam");
      await expect(title).toHaveValue(internal ? "" : "Call Sam");
    },
  );
}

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

for (const javaScriptEnabled of [false, true]) {
  test.describe(javaScriptEnabled ? "before hydration" : "without JavaScript", () => {
    test.use({ javaScriptEnabled });
    test("native form posts show errors and accept a correction", async ({ page }) => {
      if (javaScriptEnabled) await page.route("**/_next/static/**/*.js*", (route) => route.abort());
      await start(page);
      await page.goto("/todos/new");
      const title = page.getByLabel("Title");
      const create = page.getByRole("button", { name: "Create todo" });
      await title.fill(" X ");
      await create.click();
      await expect(page.getByText("Use at least three characters.")).toBeVisible();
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

test.describe("native validation", () => {
  test.use({ javaScriptEnabled: false });
  test("a blank title and malformed hours show both schema messages without JavaScript", async ({
    page,
  }) => {
    await start(page);
    await page.goto("/todos/new");
    const hours = page.getByLabel("Estimated hours");
    await hours.fill("1e2");
    await page.getByRole("button", { name: "Create todo" }).click();
    await expect(page.getByLabel("Title")).toHaveAccessibleDescription(
      "Use a unique title. Enter a title.",
    );
    await expect(hours).toHaveAccessibleDescription("Enter a number of hours.");
  });
});
