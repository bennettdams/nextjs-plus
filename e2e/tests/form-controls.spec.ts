import { expect, test, type Page } from "@playwright/test";

async function openBrowserForm(page: Page) {
  await page.goto("/form-controls");
  // The streamed form can appear before React attaches the input handlers.
  // Only the hydrated hook prevents the native reset of this empty draft.
  await expect
    .poll(() =>
      page
        .locator("#browser")
        .evaluate((form) =>
          form.dispatchEvent(new Event("reset", { bubbles: true, cancelable: true })),
        ),
    )
    .toBe(false);
}

test("a stale locale cannot reinterpret draft hours", async ({ page, context }) => {
  const setLocale = (value: string) =>
    context.addCookies([{ name: "locale", value, url: "http://127.0.0.1:3210" }]);
  await setLocale("en-US");
  await openBrowserForm(page);
  const hours = page.getByLabel("Hours");
  await hours.fill("-");
  await expect(hours).toHaveValue("-");
  await hours.fill("1.234");
  await setLocale("de-DE");
  await hours.press("Enter");
  await expect(page.locator("#browser").getByRole("alert")).toContainText("number format changed");
  await expect(hours).toHaveValue("1.234");
  await openBrowserForm(page);
  await hours.fill("1,");
  await hours.press("Enter");
  await expect(hours).toHaveAccessibleDescription("Enter hours.");
  await expect(hours).toHaveValue("1,");
  await hours.fill("1,5");
  await hours.press("Enter");
  await expect(page.getByRole("status")).toHaveText('{"intent":"save","minutes":90}');
});

test("an external submitter selects the intent and a real file reaches the action and resets", async ({
  page,
}) => {
  await openBrowserForm(page);
  await page.getByLabel("Hours").fill("2");
  const attachment = page.getByLabel("Attachment");
  await attachment.setInputFiles({
    name: "note.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Reminder"),
  });
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(
    '{"intent":"preview","minutes":120,"text":"Reminder"}',
  );
  await expect(attachment).toHaveValue("");
});

test("missing and rejected unrendered IDs appear once and callbacks run in order", async ({
  page,
}) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const submit = controls.getByText("Submit controls");
  await controls.getByText("Clear ID").click();
  await submit.click();
  await expect(controls.getByRole("alert")).toHaveText("Missing ID.");
  await controls.getByText("Unknown ID").click();
  await submit.click();
  await expect(controls.getByRole("alert")).toHaveText("Unknown ID.");
  await controls.getByText("Reset controls").click();
  await expect(controls.getByRole("alert")).toBeEmpty();
  await submit.click();
  await expect(
    controls.getByText("error → reset → success → reset", { exact: true }),
  ).toBeVisible();
  await expect(controls.locator("pre")).toContainText('"notify":false,"tags":[]');
});

test("focus the selected radio, validate a date and reset a checkbox and list", async ({
  page,
}) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const submit = controls.getByText("Submit controls");
  const work = controls.getByLabel("work");
  await work.check();
  await submit.click();
  await expect(work).toBeFocused();
  await expect(work).toHaveAccessibleDescription("Work requires notifications.");
  await controls.getByLabel("Notify").check();
  await expect(work).toHaveAttribute("aria-invalid", "false");
  await controls.getByLabel("Tags").selectOption(["red", "blue"]);
  const date = controls.getByLabel("Due date");
  await date.fill("2026-02-30");
  await submit.click();
  await expect(date).toHaveAccessibleDescription("Enter a valid date.");
  await date.fill("2026-02-28");
  await submit.click();
  await expect(controls.locator("pre")).toContainText('"notify":true,"tags":["red","blue"]');
  await expect(controls.getByLabel("Notify")).not.toBeChecked();
  await expect(controls.getByLabel("Tags")).toHaveValues([]);
  await expect(controls.getByLabel("home")).toBeChecked();
});

test("a missing submitter is safe and a new file survives a pending save", async ({ page }) => {
  await openBrowserForm(page);
  await page.getByLabel("Hours").fill("2");
  const attachment = page.getByLabel("Attachment");
  const file = (name: string) => ({ name, mimeType: "text/plain", buffer: Buffer.from(name) });
  await attachment.setInputFiles(file("first.txt"));
  let release!: () => void;
  const wait = new Promise<void>((resolve) => (release = resolve));
  await page.route(page.url(), async (route) => {
    await wait;
    await route.continue();
  });
  const sent = page.waitForRequest((request) => request.method() === "POST");
  await page.locator("#browser").evaluate((form: HTMLFormElement) => form.requestSubmit());
  await sent;
  try {
    await attachment.setInputFiles(file("second.txt"));
  } finally {
    release();
  }
  await expect(page.getByRole("status")).toHaveText(
    '{"intent":"save","minutes":120,"text":"first.txt"}',
  );
  await expect(attachment).toHaveValue(/second.txt$/);
  await page.locator("#browser").getByText("Reset").click();
  await expect(attachment).toHaveValue("");
});

test("failed preview does not change the intent of the next save", async ({ page }) => {
  await openBrowserForm(page);
  const hours = page.getByLabel("Hours");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(hours).toHaveAttribute("aria-invalid", "true");
  await hours.fill("2");
  await hours.press("Enter");
  await expect(page.getByRole("status")).toHaveText('{"intent":"save","minutes":120}');
});

test("a save reads all edits made in the same click", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  await controls.getByLabel("Note").fill("Milk");
  await controls.getByText("Save reminder").click();
  await expect(controls.locator("pre")).toContainText('"note":"Milk!"');
  await expect(controls.locator("pre")).toContainText('"notify":true');
});

test("a sibling edit cannot hide a silent change to a text field", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const date = controls.getByLabel("Due date");
  await date.fill("2026-03-01");
  await date.blur();
  await date.evaluate((input: HTMLInputElement) => {
    input.value = "2026-03-02";
  });
  await controls.getByLabel("Notify").check();
  await controls.getByText("Submit controls").click();
  await expect(date).toHaveAccessibleDescription(/Re-enter it/);
  await expect(controls.locator("pre")).toBeEmpty();
  await date.fill("2026-03-03");
  await controls.getByText("Submit controls").click();
  await expect(controls.locator("pre")).toContainText('"due":"2026-03-03"');
});

test("newline normalization preserves the original draft", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  await controls.getByText("Load note").click();
  await expect(controls.getByLabel("Note")).toHaveValue("Milk\nBread");
  // A single-line input drops the line break. That isn't a silent edit.
  await expect(controls.getByLabel("Title")).toHaveValue("MilkBread");
  await controls.getByText("Submit controls").click();
  await expect(controls.locator("pre")).toContainText('"note":"Milk\\r\\nBread"');
  await expect(controls.locator("pre")).toContainText('"title":"Milk\\r\\nBread"');
});

test("clearing a field in a slow error callback keeps its error and focus", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const title = controls.getByLabel("Title");
  await title.fill("Buy milk");
  await controls.getByText("Submit controls").press("Enter");
  await expect(title).toHaveValue("");
  await expect(title).toHaveAttribute("readonly", "");
  await expect(title).toHaveAccessibleDescription("Taken.");
  await controls
    .getByText("Finish error callback")
    .evaluate((button: HTMLButtonElement) => button.click());
  await expect(title).toBeFocused();
  await title.fill("Buy oat milk");
  await expect(title).toHaveAttribute("aria-invalid", "false");
});

test("a user edit during onError prevents a late focus change", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const title = controls.getByLabel("Title");
  await title.fill("Buy milk");
  await controls.getByText("Submit controls").click();
  await expect(title).toHaveAccessibleDescription("Taken.");
  const note = controls.getByLabel("Note");
  await note.fill("Newer edit");
  await controls
    .getByText("Finish error callback")
    .evaluate((button: HTMLButtonElement) => button.click());
  await expect(title).toBeEditable();
  await expect(note).toBeFocused();
  await expect(note).toHaveValue("Newer edit");
});

test("a synchronous setValue in onSuccess allows the callback reset", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  await controls.getByLabel("Title").fill("Buy bread");
  await controls.getByText("Submit controls").click();
  await expect(controls.locator("pre")).toContainText('"title":"Buy bread"');
  await expect(controls.getByLabel("Title")).toHaveValue("");
  await expect(controls.getByLabel("Notify")).not.toBeChecked();
});

test("a widget input event updates the draft while onChange can still reject text", async ({
  page,
}) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  await controls.getByLabel("Due date").evaluate((input: HTMLInputElement) => {
    input.value = "2026-03-02";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const note = controls.getByLabel("Note");
  await note.pressSequentially("a#b");
  await expect(note).toHaveValue("ab");
  await controls.getByText("Submit controls").click();
  await expect(controls.locator("pre")).toContainText('"due":"2026-03-02","note":"ab"');
});

test("a widget can submit immediately after dispatching input", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  await controls.getByLabel("Due date").evaluate((input: HTMLInputElement) => {
    input.value = "2026-03-02";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.form?.requestSubmit();
  });
  await expect(controls.locator("pre")).toContainText('"due":"2026-03-02"');
});

test("a portal in an iframe checks unfinished input and submits the selected radio and button", async ({
  page,
}) => {
  await openBrowserForm(page);
  const frame = page.frameLocator('iframe[title="Preview"]');
  await frame.getByLabel("large").check();
  const count = frame.getByLabel("Count");
  await count.pressSequentially("-");
  await frame.getByText("Preview").click();
  await expect(count).toBeFocused();
  await expect(count).toHaveAccessibleDescription(/./);
  await expect(frame.locator("pre")).toBeEmpty();
  await count.fill("2");
  await frame.getByText("Preview").click();
  await expect(frame.locator("pre")).toHaveText('{"size":"large","count":"2","intent":"preview"}');
});

test("a form in a portal does not submit or reset the form around it", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  await controls.getByLabel("Note").fill("Milk");
  await controls.getByText("New label").click();
  const dialog = page.getByRole("form", { name: "New label" });
  await dialog.getByLabel("Label").fill("home");
  await dialog.getByText("Add label").click();
  await expect(dialog.getByRole("status")).toHaveText("Added home");
  // The saved label is the new default.
  await dialog.getByLabel("Label").fill("work");
  await dialog.getByText("Reset label").click();
  await expect(dialog.getByLabel("Label")).toHaveValue("home");
  await expect(controls.getByLabel("Note")).toHaveValue("Milk");
  await expect(controls.locator("pre")).toBeEmpty();
});

test("a field named ownerDocument cannot break error focus", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const date = page.locator('input[name="due"]');
  await date.fill("invalid");
  await controls.evaluate((form: HTMLFormElement) => {
    const input = document.createElement("input");
    input.name = "ownerDocument";
    form.append(input);
    form.requestSubmit();
  });
  await expect(date).toBeFocused();
  await expect(date).toHaveAccessibleDescription("Enter a valid date.");
});

test("an unfinished number blocks saving only until the user clears it", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const days = controls.getByLabel("Days");
  const submit = controls.getByText("Submit controls");
  await days.pressSequentially("-");
  await controls.getByLabel("Note").focus();
  // The browser supplies the message, so its text varies.
  await expect(days).toHaveAccessibleDescription(/./);
  await expect(days).not.toHaveAccessibleDescription(/outside the form/);
  await submit.click();
  await expect(days).toBeFocused();
  await expect(controls.locator("pre")).toBeEmpty();
  await days.press("End");
  await days.press("Backspace");
  await expect(days).toHaveAttribute("aria-invalid", "false");
  await submit.click();
  await expect(controls.locator("pre")).toContainText('"days":""');
});

test("an unfinished date can be cleared again", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const start = controls.getByLabel("Start");
  const note = controls.getByLabel("Note");
  await start.focus();
  await page.keyboard.type("02");
  await note.focus();
  await expect(start).toHaveAttribute("aria-invalid", "true");
  await expect(start).not.toHaveAccessibleDescription(/outside the form/);
  await start.focus();
  await page.keyboard.press("Backspace");
  await note.focus();
  await expect(start).toHaveAttribute("aria-invalid", "false");
  await controls.getByText("Submit controls").click();
  await expect(controls.locator("pre")).toContainText('"start":""');
});

test("setValue clears just the unfinished number", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  await controls.getByLabel("Note").fill("Keep this");
  const days = controls.getByLabel("Days");
  await days.pressSequentially("-");
  await controls.getByText("Clear days").click();
  await expect(days).toHaveAttribute("aria-invalid", "false");
  await controls.getByText("Submit controls").click();
  await expect(controls.locator("pre")).toContainText('"note":"Keep this","title":"","days":""');
});

test("a reset clears an unfinished number", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const days = controls.getByLabel("Days");
  await days.pressSequentially("-");
  await controls.getByText("Reset controls").click();
  const unfinished = () => days.evaluate((input: HTMLInputElement) => input.validity.badInput);
  await expect.poll(unfinished).toBe(false);
  await expect(days).toHaveAttribute("aria-invalid", "false");
});

test("one control owns its list item errors on blur and submit", async ({ page }) => {
  await openBrowserForm(page);
  const controls = page.getByRole("form", { name: "Controls" });
  const tags = controls.getByLabel("Tags");
  await tags.focus();
  await tags.selectOption("ab");
  await tags.blur();
  await expect(tags).toHaveAccessibleDescription("A tag needs three characters.");
  await expect(tags).toHaveAttribute("aria-invalid", "true");
  await controls.getByText("Submit controls").click();
  await expect(tags).toBeFocused();
  await expect(controls.getByRole("alert")).toBeEmpty();
  await tags.selectOption("red");
  await expect(tags).toHaveAttribute("aria-invalid", "false");
  await controls.getByText("Submit controls").click();
  await expect(controls.locator("pre")).toContainText('"tags":["red"]');
});

test("a delayed reset updates defaults without replacing later edits", async ({ page }) => {
  await openBrowserForm(page);
  const editor = page.getByRole("form", { name: "Editor" });
  const draft = editor.getByRole("textbox");
  await draft.fill(" Bread ");
  await editor.getByText("Save draft").click();
  await expect(editor.getByText("save", { exact: true })).toBeVisible();
  await draft.fill("Newer edit");
  await editor.getByText("Finish refresh").click();
  await expect(draft).toHaveValue("Newer edit");
  await editor.getByText("Reset draft").click();
  await expect(draft).toHaveValue("Bread");
});

test("a later preview supersedes a delayed reset and becomes the new default", async ({ page }) => {
  await openBrowserForm(page);
  const editor = page.getByRole("form", { name: "Editor" });
  const draft = editor.getByRole("textbox");
  await draft.fill("Bread");
  await editor.getByText("Save draft").click();
  await expect(editor.getByText("save", { exact: true })).toBeVisible();
  await draft.fill("Eggs");
  await editor.getByText("Preview draft").click();
  await expect(editor.getByText("preview", { exact: true })).toBeVisible();
  await editor.getByText("Finish refresh").click();
  await expect(draft).toHaveValue("Eggs");
  await draft.fill("Beans");
  await editor.getByText("Reset draft").click();
  await expect(draft).toHaveValue("Eggs");
});

test("a version key loads refreshed server data into a new editor", async ({ page }) => {
  await openBrowserForm(page);
  const draft = page.getByRole("form", { name: "Editor" }).getByRole("textbox");
  await expect(draft).toHaveValue("Buy milk");
  await page.getByText("Load new version").click();
  await expect(draft).toHaveValue("Buy oat milk");
});
