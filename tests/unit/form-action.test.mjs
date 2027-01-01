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
  return {
    id: "42",
    title,
    password: "private",
    attachment: new globalThis.File(["private"], "private.txt"),
  };
}

test("invalid submissions return their errors without calling the handler", async () => {
  const handler = vi.fn();
  const action = defineFormAction(schema, handler);
  for (const value of [null, undefined, "wrong", [], new globalThis.FormData(), new Date()]) {
    assert.deepEqual(await action(value), fail.root("Invalid submission."));
  }
  const form = submission("  ");
  form.hours = "abc";
  assert.deepEqual(
    await action(form),
    fail.fields({ title: ["Enter a title."], hours: ["Enter hours."] }),
  );
  assert.equal(handler.mock.calls.length, 0);
});

test("the guard runs before the submission and schema checks", async () => {
  const denied = new Error("Forbidden");
  const guard = vi.fn(async () => {
    throw denied;
  });

  const transform = vi.fn((title) => title);
  const handler = vi.fn();
  const save = defineFormAction(
    schema.extend({ title: z.string().transform(transform) }),
    { guard },
    handler,
  );
  assert.equal(guard.mock.calls.length, 0);
  for (const form of [null, {}, submission(""), submission("Buy milk")]) {
    await assert.rejects(save(form), (error) => error === denied);
  }
  assert.deepEqual(guard.mock.calls, [[], [], [], []]);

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
  form.guard = "forged";
  assert.deepEqual(await save(form), ok("Buy milk"));
  user = { id: "second" };
  assert.deepEqual(await save(form), ok("Buy milk"));
  assert.deepEqual(await save(submission("")), fail.fields({ title: ["Enter a title."] }));
});

test("a guard can return a failure without exposing other properties", async () => {
  const handler = vi.fn();
  const failure = fail.root("Open a workspace first.");
  const guard = () => ({ ...failure, private: "server only" });
  const save = defineFormAction(schema, { guard }, handler);
  assert.deepEqual(await save(null), failure);
  assert.deepEqual(await save(submission("")), failure);
  assert.deepEqual(await save(submission("Buy milk")), failure);
  assert.equal(handler.mock.calls.length, 0);
});

test("a guard can return nothing on success but cannot act as a predicate", async () => {
  const handler = vi.fn(() => ok("saved"));
  for (const value of [false, true, null]) {
    const save = defineFormAction(schema, { guard: () => value }, handler);
    await assert.rejects(save(submission("Buy milk")), TypeError);
  }
  assert.equal(handler.mock.calls.length, 0);
  const save = defineFormAction(schema, { guard: () => {} }, handler);
  assert.deepEqual(await save(submission("Buy milk")), ok("saved"));
});

test("the handler only receives the parsed submission and helpers", async () => {
  const action = defineFormAction(
    schema,

    async ({ data }, ...args) => {
      assert.deepEqual(args, []);
      return ok([data.id, data.title, data.hours, data.priority, data.attachment.name]);
    },
  );
  const form = submission(" Buy oat milk ");
  form.hours = 2.7;
  form.priority = 1.234;
  assert.deepEqual(await action(form), ok(["42", "Buy oat milk", 2.7, 1.234, "private.txt"]));
});

test("the handler can return root and field failures", async () => {
  const form = submission(" Buy milk ");
  const save = defineFormAction(schema, async ({ data, fail }) =>
    data.id === "43" ? fail.root("Unavailable") : fail.fields({ title: ["Taken"] }, ["Try again"]),
  );
  form.id = "43";
  assert.deepEqual(await save(form), fail.root("Unavailable"));
  form.id = "42";
  assert.deepEqual(await save(form), fail.fields({ title: ["Taken"] }, ["Try again"]));
});

test("unknown fields are programmer errors and thrown errors propagate", async () => {
  for (const name of ["titel", "constructor", "$ACTION_ID"]) {
    const save = defineFormAction(schema, {}, async ({ fail }) =>
      fail.fields({ [name]: ["Taken"] }),
    );
    await assert.rejects(save(submission("Buy milk")), TypeError);
    const nested = defineFormAction(schema, ({ fail }) => fail.at([name, 0], "Taken"));
    await assert.rejects(nested(submission("Buy milk")), TypeError);
  }
  const error = new Error("unavailable");
  const save = defineFormAction(schema, {}, async () => {
    throw error;
  });
  await assert.rejects(save(submission("Buy milk")), (thrown) => thrown === error);
});

test("a custom failure cannot send extra properties to the browser", async () => {
  const save = defineFormAction(schema, async ({ data, fail }) => ({
    ...fail.root("Unavailable"),
    password: data.password,
  }));
  assert.deepEqual(await save(submission("Buy milk")), fail.root("Unavailable"));
});

test("the handler returns its data without any options", async () => {
  const save = defineFormAction(schema, async ({ data }) => ok({ id: data.id, title: data.title }));
  assert.deepEqual(
    await save(submission("  Buy oat milk  ")),
    ok({ id: "42", title: "Buy oat milk" }),
  );
});

test("missing, malformed and multiple IDs cannot reach the handler", async () => {
  const handler = vi.fn();
  const save = defineFormAction(schema, handler);
  for (const id of [undefined, "bad", ["42", "43"]]) {
    const result = await save({ ...submission("Buy milk"), id });
    assert.equal(result.status, "error");
    assert.deepEqual(result.issues[0].path, ["id"]);
  }
  assert.equal(handler.mock.calls.length, 0);
  assert.throws(() => defineFormAction(schema, { guard: false }, handler), /guard/);
});

test("nested conflicts preserve indexes and distinguish literal dotted keys", async () => {
  const schema = z.object({
    "item.name": z.string(),
    item: z.array(z.object({ name: z.string() })),
  });
  const draft = { "item.name": "a", item: [{ name: "b" }] };
  const path = ["item", 0, "name"];
  const save = defineFormAction(schema, ({ fail }) => fail.at(path, "Taken"));
  const result = await save(draft);
  path[1] = 1;
  assert.deepEqual(result, {
    status: "error",
    issues: [{ path: ["item", 0, "name"], message: "Taken" }],
  });
  const flat = defineFormAction(schema, ({ fail }) => fail.fields({ "item.name": ["Taken"] }));
  assert.deepEqual((await flat(draft)).issues[0].path, ["item.name"]);
  const invalid = defineFormAction(schema, ({ fail }) => fail.at(path, " "));
  await assert.rejects(invalid(draft), TypeError);
});

test("a direct action validates raw input and returns transformed output", async () => {
  const schema = z
    .object({ hours: z.number() })
    .transform(({ hours }) => ({ minutes: hours * 60 }));
  const save = defineFormAction(schema, ({ data }) => ok(data));
  assert.deepEqual(await save({ hours: 2 }), ok({ minutes: 120 }));
  assert.equal((await save({ minutes: 120 })).status, "error");
});

test("a handler can return or throw without being async", async () => {
  const save = defineFormAction(schema, ({ data }) => ok(data.title));
  assert.deepEqual(await save(submission("Buy milk")), ok("Buy milk"));
  const error = new Error("unavailable");
  const failing = defineFormAction(schema, () => {
    throw error;
  });
  await assert.rejects(failing(submission("Buy milk")), (thrown) => thrown === error);
});

test("number text keeps locale and incomplete values distinct", async () => {
  const { numberText } = await import("nextjs-plus");
  const german = numberText({ locale: "de-DE" });
  const english = numberText({ locale: "en-US" });
  assert.equal(german.parse("1.234"), 1234);
  assert.equal(english.parse("1.234"), 1.234);
  assert.equal(german.parse("1.234,5"), 1234.5);
  for (const invalid of ["1,", "-", "", "1.23", "Infinity"])
    assert.equal(german.safeParse(invalid).success, false);
  assert.equal(numberText().safeParse("1e2").success, false);
  assert.equal(numberText().parse("-1.25"), -1.25);
  // A missing value gets the same message as unreadable text.
  for (const missing of [undefined, null, "abc"]) {
    const { error } = numberText({ error: "Enter hours." }).safeParse(missing);
    assert.deepEqual(
      error.issues.map((issue) => issue.message),
      ["Enter hours."],
    );
  }
});

test("omitting a partial field differs from deliberately clearing it", async () => {
  const save = defineFormAction(z.object({ due: z.iso.date().nullable().optional() }), ({ data }) =>
    ok(data),
  );
  assert.deepEqual(await save({}), ok({}));
  assert.deepEqual(await save({ due: null }), ok({ due: null }));
  assert.equal((await save({ due: "2026-02-30" })).status, "error");
});

test("numberText formats saved numbers as decimal text in the draft locale", async () => {
  const { numberText } = await import("nextjs-plus");
  assert.equal(numberText().encode(1e-7), "0.0000001");
  assert.equal(numberText({ locale: "de-DE" }).encode(1234.5), "1234,5");
  for (const locale of [undefined, "en-US", "de-DE", "fr-FR", "ar-EG", "hi-IN"]) {
    const field = numberText({ locale });
    for (const value of [-0, 0, -1.234, 1e-7, 1e21, Number.MIN_VALUE, Number.MAX_VALUE]) {
      const text = field.encode(value);
      assert.doesNotMatch(text, /e/i);
      assert.equal(field.parse(text), value);
    }
    assert.equal(field.safeEncode(Infinity).success, false);
  }
});
