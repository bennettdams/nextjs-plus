import assert from "node:assert/strict";
import { File } from "node:buffer";
import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { test } from "vitest";
import { z } from "zod";
import { formFields, parseFormData } from "nextjs-plus/form-data";

function form(values) {
  const data = new globalThis.FormData();
  for (const [key, entries] of Object.entries(values)) {
    for (const entry of [entries].flat()) data.append(key, entry);
  }
  return data;
}

function read(schema, values, options) {
  const result = parseFormData(schema, form(values), options);
  if (!result.success) throw result.error;
  return result.data;
}

function paths(schema, values, options) {
  const result = parseFormData(schema, form(values), options);
  assert.equal(result.success, false);
  assert.ok(result.error instanceof z.ZodError);
  return result.error.issues.map((issue) => issue.path);
}

test("names come from the shape and only declared controls enter a strict object", () => {
  const schema = z.strictObject({ title: z.string(), done: z.boolean().optional() });
  const fields = formFields(schema);
  assert.deepEqual(fields, { title: "title", done: "done" });
  assert.ok(Object.isFrozen(fields));
  assert.deepEqual(read(schema, { title: "", $ACTION_1: "internal", admin: "on" }), { title: "" });
  const reserved = z.object({ $ACTION_1: z.string().optional() });
  assert.deepEqual(formFields(reserved), {});
  assert.deepEqual(read(reserved, { $ACTION_1: "internal" }), {});
});

test("field names must survive FormData and Zod without collisions or lost keys", () => {
  for (const key of ["__proto__", "\uD800", Symbol("field")]) {
    const schema = z.object({ [key]: z.string() });
    assert.throws(() => formFields(schema), /form field/i);
    assert.throws(() => parseFormData(schema, form({ "\uFFFD": "x" })), /form field/i);
  }
  const schema = z.object({ constructor: z.string(), "🍎": z.number() });
  assert.deepEqual(read(schema, { constructor: "name", "🍎": "2" }), {
    constructor: "name",
    "🍎": 2,
  });
});

test("numeric enums accept member values and ignore TypeScript reverse mappings", () => {
  const priority = z.enum({ 0: "Low", 1: "High", Low: 0, High: 1 });
  const schema = z.object({ priority: priority.optional() });
  assert.deepEqual(read(schema, {}), {});
  assert.deepEqual(read(schema, { priority: "0" }), { priority: 0 });
  assert.deepEqual(paths(schema, { priority: "2" }), [["priority"]]);
  assert.deepEqual(paths(schema, { priority: "Low" }), [["priority"]]);
});

test("coercion cannot fill in missing required fields", () => {
  const schema = z.object({
    title: z.coerce.string().min(1),
    done: z.coerce.boolean(),
  });
  assert.deepEqual(paths(schema, {}), [["title"], ["done"]]);
  assert.deepEqual(read(schema, { title: "Milk", done: "false" }), { title: "Milk", done: false });
  const edit = z.object({
    title: schema.shape.title.optional(),
    done: schema.shape.done.default(false),
  });
  assert.deepEqual(read(edit, {}), { done: false });
});

test("missing and cleared fields use schema rules without implicit zero or epoch", () => {
  const schema = z.object({
    page: z.number().nullable().optional(),
    priority: z.number().default(2),
    note: z.string().default("draft"),
    due: z.date().optional(),
    time: z.date().nullable().optional(),
    done: z.boolean().default(false),
  });
  assert.deepEqual(read(schema, {}), { priority: 2, done: false, note: "draft" });
  assert.deepEqual(read(schema, { page: "", priority: "", due: "", time: "", note: "" }), {
    page: null,
    priority: 2,
    time: null,
    done: false,
    note: "",
  });
  const required = z.object({ page: z.number(), due: z.date() });
  assert.deepEqual(paths(required, { page: "", due: "" }), [["page"], ["due"]]);
});

test("repeated fields preserve order and errors include item indices", () => {
  const schema = z.object({
    labels: z
      .array(z.enum(["work", "home"]))
      .readonly()
      .default([]),
    ids: z.array(z.number().positive()).optional(),
  });
  const labels = ["work", "home", "work"];
  assert.deepEqual(read(schema, { labels, ids: ["3", "2"] }), { labels, ids: [3, 2] });
  assert.deepEqual(read(schema, { labels: "work" }), { labels: ["work"] });
  assert.deepEqual(read(schema, {}), { labels: [] });
  assert.deepEqual(paths(schema, { labels: ["work", "other"], ids: ["0"] }), [
    ["labels", 1],
    ["ids", 0],
  ]);
  assert.deepEqual(paths(schema, { ids: ["1", "1e2"] }), [["ids", 1]]);
});

test("checkboxes support explicit true and false, omitted patch fields stay absent", () => {
  const schema = z.object({ done: z.boolean().optional() });
  assert.deepEqual(read(schema, {}), {});
  for (const entry of ["on", "true", "false"]) {
    assert.equal(read(schema, { done: entry }).done, entry !== "false");
  }
  for (const entry of ["off", "0", "y", "TRUE", ["false", "on"]]) {
    assert.deepEqual(paths(schema, { done: entry }), [["done"]]);
  }
});

test("blank required boolean items cannot turn into false through coercion", () => {
  const flag = z.coerce.boolean();
  const schema = z.object({ flags: z.array(flag).optional() });
  assert.deepEqual(paths(schema, { flags: ["on", ""] }), [["flags", 1]]);
  assert.deepEqual(read(schema, { flags: ["on", "false"] }), { flags: [true, false] });
  const strict = z.object({ flags: z.array(z.boolean("Choose yes or no.")) });
  const result = parseFormData(strict, form({ flags: "" }));
  assert.equal(result.error.issues[0].message, "Choose yes or no.");
  for (const [item, expected] of [
    [flag.nullable(), null],
    [flag.optional(), undefined],
    [flag.default(true), true],
    [flag.prefault(true), true],
  ]) {
    assert.deepEqual(read(z.object({ flags: z.array(item) }), { flags: "" }), {
      flags: [expected],
    });
  }
});

test("decimal grammar stays strict for defaulted, optional and localized numbers", () => {
  const schema = z.object({ price: z.number().default(1), hours: z.number().optional() });
  for (const price of ["1e2", "+1", " 1", "1 ", "0x10", ".1", "1.", "2,7", "9".repeat(310)]) {
    assert.deepEqual(paths(schema, { price }), [["price"]]);
  }
  const options = { locale: "de-DE", nativeNumbers: ["hours"] };
  assert.deepEqual(read(schema, { price: "1.234", hours: "1.234" }, options), {
    price: 1234,
    hours: 1.234,
  });
  assert.equal(read(schema, { price: "-1.234,56" }, options).price, -1234.56);
  assert.equal(read(schema, { price: "2,7" }, options).price, 2.7);
  for (const price of ["1.23", "12..345", "1.2.345", "2,7kg", "2,7,1", "1e2", "2,7.000", "2,"]) {
    assert.deepEqual(paths(schema, { price }, options), [["price"]]);
  }
  assert.equal(read(schema, { price: "12,34,567.8" }, { locale: "en-IN" }).price, 1234567.8);
  assert.throws(() => read(schema, {}, { locale: "xx-XX" }), RangeError);
});

test("nativeNumbers rejects unknown and nonnumeric fields even when absent", () => {
  const schema = z.object({
    amount: z.number(),
    title: z.string().optional(),
    length: z
      .string()
      .transform((text) => text.length)
      .optional(),
    $ACTION_1: z.number().optional(),
  });
  const data = form({ amount: "1.234" });
  for (const key of ["title", "length", "ammount", "constructor", "$ACTION_1"]) {
    assert.throws(
      () => parseFormData(schema, data, { locale: "de-DE", nativeNumbers: [key] }),
      (error) => error instanceof TypeError && error.message.includes(`"${key}"`),
    );
  }
});

test("nativeNumbers follows numeric inputs through arrays, nullable fields and pipes", () => {
  const schema = z.object({
    amounts: z.array(z.number().nullable()).readonly(),
    cost: z.number().transform(String),
  });
  const options = { locale: "de-DE", nativeNumbers: ["amounts", "cost"] };
  assert.deepEqual(read(schema, { amounts: ["1.234", ""], cost: "2.345" }, options), {
    amounts: [1.234, null],
    cost: "2.345",
  });
});

test("localized decimals accept the locale's negative prefix and the keyboard minus", () => {
  const schema = z.object({ price: z.number() });
  for (const locale of ["sv-SE", "fa-IR"]) {
    const format = new Intl.NumberFormat(locale, { numberingSystem: "latn" });
    const price = format.format(-12345.6);
    assert.equal(read(schema, { price }, { locale }).price, -12345.6);
    assert.equal(read(schema, { price: "-" + format.format(12345.6) }, { locale }).price, -12345.6);
    assert.deepEqual(paths(schema, { price: "-" + price }, { locale }), [["price"]]);
  }
});

test("only explicit instants become dates, calendar strings remain text", () => {
  const schema = z.object({ due: z.iso.date(), reminder: z.date().optional() });
  const due = "2026-03-01";
  const values = read(schema, { due, reminder: "2026-03-01T10:00+01:00" });
  assert.deepEqual(values, { due, reminder: new Date("2026-03-01T09:00:00Z") });
  for (const reminder of [due, "2026-03-01T10:00", "2026-02-29T10:00Z", "0"]) {
    assert.deepEqual(paths(schema, { due, reminder }), [["reminder"]]);
  }
});

test("files stay intact and only an empty unnamed file counts as unselected", () => {
  const schema = z.object({ attachment: z.file().optional(), files: z.array(z.file()).optional() });
  const empty = new File([], "");
  const named = new File([], "empty.txt");
  const file = new File(["text"], "note.txt");
  assert.deepEqual(read(schema, { attachment: empty, files: empty }), {});
  assert.equal(read(schema, { attachment: named }).attachment, named);
  assert.equal(read(schema, { files: [empty, file] }).files[0], file);
  assert.deepEqual(paths(schema, { attachment: "file" }), [["attachment"]]);
  assert.deepEqual(paths(z.object({ title: z.string() }), { title: file }), [["title"]]);
});

test("trusted inputs are validated and collisions fail even for empty or repeated entries", () => {
  const schema = z.object({ author: z.number().positive(), title: z.string() });
  const options = { extra: { author: 42 } };
  assert.deepEqual(read(schema, { title: "Buy milk" }, options), { title: "Buy milk", author: 42 });
  assert.deepEqual(paths(schema, { title: "" }, { extra: { author: 0 } }), [["author"]]);
  assert.deepEqual(paths(schema, { author: "", title: ["x", "x"] }, options), [
    ["author"],
    ["title"],
  ]);
  assert.deepEqual(paths(schema, { author: ["42", "7"] }, options), [["author"]]);
  assert.throws(() => read(schema, {}, { extra: { role: "admin" } }), /role/);
});

test("trusted fields cannot disappear during property enumeration", () => {
  const schema = z.object({ author: z.string() });
  const hidden = Object.defineProperty({}, "author", { value: "trusted" });
  assert.deepEqual(read(schema, {}, { extra: hidden }), { author: "trusted" });
  assert.deepEqual(paths(schema, { author: "submitted" }, { extra: hidden }), [["author"]]);
  class Session {
    get author() {
      return "trusted";
    }
  }
  for (const extra of [new Session(), { [Symbol("author")]: "trusted" }]) {
    assert.throws(() => read(schema, { author: "submitted" }, { extra }), TypeError);
  }
  const record = Object.assign(Object.create(null), { author: "trusted" });
  assert.deepEqual(read(schema, {}, { extra: record }), { author: "trusted" });
});

test("pipes decode their input once and leave the submitted display text untouched", () => {
  let calls = 0;
  const schema = z.object({
    cost: z
      .number()
      .transform((value) => {
        calls++;
        return String(value);
      })
      .optional(),
    lengths: z.array(z.string().transform((value) => value.length)).pipe(z.array(z.number())),
    draft: z.literal(true),
  });
  const data = form({ cost: "2,70", lengths: ["01", "xyz"], draft: "on" });
  const result = parseFormData(schema, data, { locale: "de-DE" });
  assert.deepEqual(result.data, { cost: "2.7", lengths: [2, 3], draft: true });
  assert.equal(calls, 1);
  assert.equal(data.get("cost"), "2,70");
});

test("wrappers preserve item nullability and run prefault transforms only after decoding", () => {
  let calls = 0;
  const schema = z.object({
    units: z
      .number()
      .transform((value) => {
        calls++;
        return value * 2;
      })
      .prefault(3),
    page: z.number().optional().nonoptional(),
    dates: z.array(z.date().nullable()),
    ids: z.array(z.number()).nullable().optional(),
  });
  const values = { page: "2", dates: ["", "2026-03-01T10:00Z"] };
  assert.deepEqual(paths(schema, { ...values, page: "1e2" }), [["page"]]);
  assert.equal(calls, 0);
  assert.deepEqual(read(schema, values), {
    units: 6,
    page: 2,
    dates: [null, new Date("2026-03-01T10:00Z")],
  });
  assert.equal(calls, 1);
  assert.deepEqual(paths(schema, { ...values, page: "", ids: "" }), [["page"], ["ids", 0]]);
});

test("unsupported input shapes name the offending field", () => {
  for (const item of [
    z.union([z.number(), z.string()]),
    z.array(z.array(z.string())),
    z.preprocess(String, z.string()),
  ]) {
    assert.throws(() => read(z.object({ item }), { item: "1" }), /field "item"/);
  }
});

test("generated Drizzle insert fields use the same decoder", () => {
  const todos = pgTable("todos", {
    id: integer().generatedAlwaysAsIdentity(),
    title: text().notNull(),
    priority: integer().default(1).notNull(),
    due: timestamp(),
  });
  const schema = createInsertSchema(todos);
  assert.deepEqual(read(schema, { id: "7", title: "Milk", priority: "2", due: "" }), {
    title: "Milk",
    priority: 2,
    due: null,
  });
  assert.deepEqual(paths(schema, { title: "Milk", priority: "1e2" }), [["priority"]]);
});
