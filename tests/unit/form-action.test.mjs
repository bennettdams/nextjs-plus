import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { z } from "zod";
import { fail, ok } from "nextjs-plus";
import { defineFormAction } from "nextjs-plus/server";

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

test("the guard runs before the submission, locale and schema checks", async () => {
  const denied = new Error("Forbidden");
  const guard = vi.fn(async () => {
    throw denied;
  });
  const locale = vi.fn(() => "de-DE");
  const transform = vi.fn((title) => title);
  const handler = vi.fn();
  const save = defineFormAction(
    schema.extend({ title: z.string().transform(transform) }),
    { guard, locale },
    handler,
  );
  assert.equal(guard.mock.calls.length, 0);
  for (const form of [{}, submission(""), submission("Buy milk")]) {
    await assert.rejects(save(null, form), (error) => error === denied);
  }
  assert.deepEqual(guard.mock.calls, [[], [], []]);
  assert.equal(locale.mock.calls.length, 0);
  assert.equal(transform.mock.calls.length, 0);
  assert.equal(handler.mock.calls.length, 0);
});

test("the handler gets the current guard result, independent of submitted values", async () => {
  let user = { id: "first" };
  const save = defineFormAction(schema, { guard: async () => user }, ({ data, guard }) => {
    assert.equal(guard, user);
    return ok(data.title);
  });
  const form = submission(" Buy milk ");
  form.set("guard", "forged");
  assert.deepEqual(await save({ guard: "previous" }, form), ok("Buy milk"));
  user = { id: "second" };
  assert.deepEqual(await save(null, form), ok("Buy milk"));
  assert.deepEqual(await save(null, submission("")), fail.fields({ title: ["Enter a title."] }));
});

test("a guard can return a failure without exposing other properties", async () => {
  const handler = vi.fn();
  const failure = fail.root("Open a workspace first.");
  const guard = () => ({ ...failure, private: "server only" });
  const save = defineFormAction(schema, { guard }, handler);
  assert.deepEqual(await save(null, submission("")), failure);
  assert.deepEqual(await save(null, submission("Buy milk")), failure);
  assert.equal(handler.mock.calls.length, 0);
});

test("a guard can return nothing on success but cannot act as a predicate", async () => {
  const handler = vi.fn(() => ok("saved"));
  for (const value of [false, true, null]) {
    const save = defineFormAction(schema, { guard: () => value }, handler);
    await assert.rejects(save(null, submission("Buy milk")), TypeError);
  }
  assert.equal(handler.mock.calls.length, 0);
  const save = defineFormAction(schema, { guard: () => {} }, handler);
  assert.deepEqual(await save(null, submission("Buy milk")), ok("saved"));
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
  assert.throws(() => defineFormAction(schema, { guard: false }, handler), /guard/);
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

test("a stale locale stops a localized number before validation or saving", async () => {
  const transform = vi.fn((value) => value);
  const estimates = z.object({ hours: z.array(z.number().transform(transform)) });
  const handler = vi.fn(({ data }) => ok(data.hours));
  const save = defineFormAction(estimates, { locale: async () => "en-US" }, handler);
  const form = new globalThis.FormData();
  form.append("hours", "1.234");
  form.append("hours", "2");
  const result = await save(null, form, "de-DE");
  assert.equal(result.status, "error");
  assert.deepEqual(result.issues[0].path, []);
  assert.equal(transform.mock.calls.length, 0);
  assert.equal(handler.mock.calls.length, 0);
  assert.deepEqual(await save(result, form, "en-US"), ok([1.234, 2]));
});

test("a locale change leaves native numbers and empty or omitted numbers alone", async () => {
  const save = defineFormAction(
    schema,
    { locale: () => "de-DE", nativeNumbers: ["priority"] },
    ({ data }) => ok(data.priority),
  );
  const form = submission("Buy milk");
  form.set("priority", "1.234");
  assert.deepEqual(await save(null, form, "en-US"), ok(1.234));
  form.set("hours", "");
  assert.deepEqual(await save(null, form, "en-US"), ok(1.234));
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
