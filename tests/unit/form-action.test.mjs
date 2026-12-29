import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { z } from "zod";
import { fail, defineFormAction, ok } from "nextjs-plus/server";

vi.mock("server-only", () => ({}));

const schema = z.object({
  id: z.string().regex(/^[0-9]+$/, "Invalid ID."),
  title: z.string().trim().min(1, "Enter a title."),
  password: z.string(),
  hours: z.number("Enter hours.").optional(),
  priority: z.number().optional(),
  attachment: z.file().optional(),
});

function submission(title) {
  const form = new globalThis.FormData();
  form.set("id", "42");
  form.set("title", title);
  form.set("password", "private");
  form.set("attachment", new globalThis.File(["private"], "private.txt"));
  return form;
}

test("invalid submissions return their errors without calling the handler", async () => {
  const handler = vi.fn();
  const action = defineFormAction(schema, handler);
  assert.deepEqual(await action(null, {}), fail.root("Invalid submission."));
  const form = submission("  ");
  form.set("hours", "abc");
  assert.deepEqual(
    await action(null, form),
    fail.fields({ title: ["Enter a title."], hours: ["Enter hours."] }),
  );
  assert.equal(handler.mock.calls.length, 0);
});

test("the handler only receives the parsed submission and helpers", async () => {
  const action = defineFormAction(
    schema,
    { locale: "de-DE", nativeNumbers: ["priority"] },
    async ({ data }, ...args) => {
      assert.deepEqual(args, []);
      return ok([data.id, data.title, data.hours, data.priority, data.attachment.name]);
    },
  );
  const form = submission(" Buy oat milk ");
  form.set("hours", "2,7");
  form.set("priority", "1.234");
  assert.deepEqual(
    await action(ok("previous"), form),
    ok(["42", "Buy oat milk", 2.7, 1.234, "private.txt"]),
  );
});

test("the handler can return root and field failures", async () => {
  const form = submission(" Buy milk ");
  const save = defineFormAction(schema, async ({ data, fail }) =>
    data.id === "43" ? fail.root("Unavailable") : fail.fields({ title: ["Taken"] }, ["Try again"]),
  );
  form.set("id", "43");
  assert.deepEqual(await save(null, form), fail.root("Unavailable"));
  form.set("id", "42");
  assert.deepEqual(await save(null, form), fail.fields({ title: ["Taken"] }, ["Try again"]));
});

test("unknown fields are programmer errors and thrown errors propagate", async () => {
  for (const name of ["titel", "constructor", "$ACTION_ID"]) {
    const save = defineFormAction(schema, {}, async ({ fail }) =>
      fail.fields({ [name]: ["Taken"] }),
    );
    await assert.rejects(save(null, submission("Buy milk")), TypeError);
  }
  const error = new Error("unavailable");
  const save = defineFormAction(schema, {}, async () => {
    throw error;
  });
  await assert.rejects(save(null, submission("Buy milk")), (thrown) => thrown === error);
});

test("a custom failure cannot send extra properties to the browser", async () => {
  const save = defineFormAction(schema, async ({ data, fail }) => ({
    ...fail.root("Unavailable"),
    password: data.password,
  }));
  assert.deepEqual(await save(null, submission("Buy milk")), fail.root("Unavailable"));
});

test("the handler returns its data without any options", async () => {
  const save = defineFormAction(schema, async ({ data }) => ok({ id: data.id, title: data.title }));
  assert.deepEqual(
    await save(null, submission("  Buy oat milk  ")),
    ok({ id: "42", title: "Buy oat milk" }),
  );
});

test("missing, malformed and duplicate IDs cannot reach the handler", async () => {
  const handler = vi.fn();
  const save = defineFormAction(schema, handler);
  for (const ids of [[], ["bad"], ["42", "43"]]) {
    const form = submission("  Buy milk  ");
    form.delete("id");
    for (const id of ids) form.append("id", id);
    const result = await save(null, form);
    assert.equal(result.status, "error");
    assert.deepEqual(result.issues[0].path, ["id"]);
  }
  assert.equal(handler.mock.calls.length, 0);
});

test("unsupported schemas and options fail when the action is defined", () => {
  const handler = vi.fn();
  const nested = z.object({ title: z.object({ text: z.string() }) });
  assert.throws(() => defineFormAction(nested, handler), /Unsupported Zod schema/);
  assert.throws(
    () => defineFormAction(schema, { nativeNumbers: ["title"] }, handler),
    /nativeNumbers/,
  );
  assert.throws(() => defineFormAction(schema, { locale: "not a locale" }, handler), RangeError);
});

test("a locale function is read again for every submission", async () => {
  let locale = "de-DE";
  const getLocale = vi.fn(async () => locale);
  const save = defineFormAction(schema, { locale: getLocale }, async ({ data }) => ok(data.hours));
  const form = submission("Buy milk");
  form.set("hours", "1.234");
  assert.equal(getLocale.mock.calls.length, 0);
  assert.deepEqual(await save(null, form), ok(1234));
  locale = "en-US";
  assert.deepEqual(await save(null, form), ok(1.234));
  assert.equal(getLocale.mock.calls.length, 2);
});

test("a locale function that returns an unsupported locale throws", async () => {
  const save = defineFormAction(schema, { locale: () => "not a locale" }, vi.fn());
  await assert.rejects(save(null, submission("Buy milk")), RangeError);
});

test("a handler can return or throw without being async", async () => {
  const save = defineFormAction(schema, ({ data }) => ok(data.title));
  assert.deepEqual(await save(null, submission("Buy milk")), ok("Buy milk"));
  const error = new Error("unavailable");
  const failing = defineFormAction(schema, () => {
    throw error;
  });
  await assert.rejects(failing(null, submission("Buy milk")), (thrown) => thrown === error);
});
