import assert from "node:assert/strict";
import { test } from "vitest";
import { z } from "zod";
import { parseFormData } from "nextjs-plus";
import { hiddenValue } from "../../src/actions/client/hidden.ts";
import { formErrors } from "../../src/actions/client/errors.ts";

test("group repeated and nested issues by field and keep unmapped messages visible", () => {
  const issues = [
    { path: ["items", 2, "name"], message: "Invalid name" },
    { path: [], message: "Could not save" },
    { path: ["items", 0], message: "Required" },
    { path: ["ownerId"], message: "Unknown owner" },
    { path: ["toString"], message: "Unknown control" },
    { path: [Symbol()], message: "Unknown symbol" },
  ];
  const errors = formErrors({ items: "items" }, issues, new Set());
  assert.deepEqual(errors.fields.get("items"), ["Invalid name", "Required"]);
  assert.deepEqual(errors.root, [
    "Could not save",
    "Unknown owner",
    "Unknown control",
    "Unknown symbol",
  ]);
});

test("editing one field hides only its returned messages", () => {
  const errors = formErrors(
    { title: "title", label: "label" },
    [
      { path: ["title"], message: "Already used" },
      { path: ["label"], message: "Choose a list" },
      { path: [], message: "Try again" },
    ],
    new Set(["title"]),
  );
  assert.deepEqual([...errors.fields], [["label", ["Choose a list"]]]);
  assert.deepEqual(errors.root, ["Try again"]);
});

test("hidden inputs round-trip scalar values before schema transforms", () => {
  const schema = z.object({
    id: z.string(),
    done: z.boolean(),
    start: z.date(),
    amount: z.number(),
    hours: z.number().transform(String),
  });
  const start = new Date("2026-02-01T10:00:00.000Z");
  const data = { id: "0042", done: false, start, amount: -1.23789e-8, hours: 2.5 };
  const form = new globalThis.FormData();
  for (const [key, value] of Object.entries(data)) {
    form.set(key, hiddenValue(key, value, key === "hours" ? undefined : "de-DE"));
  }
  assert.equal(form.get("amount"), "-0,0000000123789");
  assert.deepEqual(parseFormData(schema, form, { locale: "de-DE", nativeNumbers: ["hours"] }), {
    success: true,
    data: { ...data, hours: "2.5" },
  });
});

test("a hidden null reaches nullable fields as null", () => {
  const schema = z.object({
    hours: z.number().nullable(),
    due: z.date().nullable(),
    done: z.boolean().nullable(),
    authorId: z.string().nullable(),
  });
  const form = new globalThis.FormData();
  for (const key of Object.keys(schema.shape)) form.set(key, hiddenValue(key, null));
  assert.deepEqual(parseFormData(schema, form).data, {
    hours: null,
    due: null,
    done: null,
    authorId: null,
  });
});

test("hidden values that cannot be submitted name their field", () => {
  for (const value of [NaN, Infinity, new Date("oops")]) {
    assert.throws(() => hiddenValue("hours", value), { name: "TypeError", message: /"hours"/ });
  }
});
