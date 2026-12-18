import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { redirect } from "next/navigation.js";
import { z } from "zod";
import { fail, ok } from "nextjs-plus/actions";

vi.mock("server-only", () => ({}));

test("success preserves the payload, including falsy values", () => {
  for (const data of [0, false, null, { id: 1 }]) {
    assert.deepEqual(ok(data), { status: "success", data });
  }
});

test("root and field failures share one ordered list of messages", () => {
  const root = { path: [], message: "Could not save" };
  assert.deepEqual(fail.root(root.message), { status: "error", issues: [root] });
  const errors = { title: ["Too short", "Already used"], "items.0": ["Invalid item"] };
  const result = fail.fields(errors, [root.message]);
  errors.title.pop();
  assert.deepEqual(result, {
    status: "error",
    issues: [
      { path: ["title"], message: "Too short" },
      { path: ["title"], message: "Already used" },
      { path: ["items.0"], message: "Invalid item" },
      root,
    ],
  });
});

test("Zod errors preserve nested indices, repeated messages and root issues without raw data", () => {
  const schema = z
    .object({
      items: z.array(z.object({ name: z.string().min(7, "Too short").startsWith("A", "Use A") })),
    })
    .refine(() => false, "Cannot save");
  const { error } = schema.safeParse(
    { items: [{ name: "Allowed" }, { name: "secret" }] },
    { reportInput: true },
  );
  const result = fail.fromSchema(error);
  error.issues[0].path.pop();
  assert.deepEqual(result, {
    status: "error",
    issues: [
      { path: ["items", 1, "name"], message: "Too short" },
      { path: ["items", 1, "name"], message: "Use A" },
      { path: [], message: "Cannot save" },
    ],
  });
});

test("issues with unserializable paths remain visible at the root", () => {
  const error = new z.ZodError([{ code: "custom", path: ["form", Symbol()], message: "Invalid" }]);
  assert.deepEqual(fail.fromSchema(error), fail.root("Invalid"));
});

test("rejects empty failures and malformed messages", () => {
  for (const errors of [{}, { title: [] }, { title: "invalid" }, { title: [false] }]) {
    assert.throws(() => fail.fields(errors), TypeError);
  }
  assert.throws(() => fail.root("  "), TypeError);
  assert.throws(() => fail.fields({ title: [""] }), TypeError);
  assert.throws(() => fail.fields({}, "invalid"), TypeError);
  assert.throws(() => fail.fromSchema(new z.ZodError([])), TypeError);
});

test("unexpected errors and redirects propagate during message lookup", () => {
  const error = new Error("database unavailable");
  const lookup = (getTitle) =>
    fail.fields({
      get title() {
        return getTitle();
      },
    });
  assert.throws(
    () =>
      lookup(() => {
        throw error;
      }),
    (thrown) => thrown === error,
  );
  assert.throws(() => lookup(() => redirect("/todos")), /NEXT_REDIRECT/);
});
